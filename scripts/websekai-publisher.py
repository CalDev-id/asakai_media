#!/usr/bin/env python3
"""Separate, opt-in Websekai → Asakai publisher; never updates the INFO ledger."""
import contextlib, fcntl, json, os, re, sqlite3, sys, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(os.environ.get('WEBSEKAI_DATA_DIR', '/home/caldev/.openclaw/workspaces/websekai-v02-staging/data'))
STATE = Path(os.environ.get('ASAKAI_PUBLISH_STATE', str(ROOT / 'asakai-publisher.sqlite')))
TOKEN = Path(os.environ.get('ASAKAI_PUBLISH_TOKEN_FILE', '/etc/asakai-media/websekai-publisher.token'))
ENDPOINT = os.environ.get('ASAKAI_PUBLISH_URL', 'http://127.0.0.1:3004/api/v1/integrations/websekai')
CATEGORIES = {'ANIME NEWS':'anime', 'GAME NEWS':'gaming', 'VTUBER NEWS':'vtuber', 'INFO JAPAN':'culture'}

def connect_ro(path):
    return sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=5)

def prepare(row, meta):
    source, name, title, subtitle, caption, category, message = row
    image = meta.get('source_image_url') if isinstance(meta, dict) else None
    if isinstance(meta, dict) and (meta.get('image_method') == 'fallback_generated' or image == source):
        raise ValueError('unverified_source_image')
    mapped = CATEGORIES.get(category)
    if not mapped or not image or not re.fullmatch(r'\d{10,25}', str(message or '')):
        raise ValueError('missing_category_image_or_receipt')
    title = (title or '').strip(); caption = (caption or '').strip(); excerpt = (subtitle or caption).strip()
    if not title or len(caption) < 40: raise ValueError('missing_editorial_copy')
    return {'sourceUrl':source, 'imageUrl':image, 'sourceName':(name or 'Sumber')[:160],
            'discordMessageId':str(message), 'title':title[:220], 'excerpt':excerpt[:360],
            'content':caption[:12000], 'category':mapped}

def run():
    if not TOKEN.is_file(): raise RuntimeError('publisher_token_missing')
    if ENDPOINT != 'http://127.0.0.1:3004/api/v1/integrations/websekai': raise RuntimeError('endpoint_not_loopback')
    secret = TOKEN.read_text().strip()
    if len(secret) < 32: raise RuntimeError('publisher_token_invalid')
    STATE.parent.mkdir(parents=True, exist_ok=True)
    with open(str(STATE) + '.lock', 'a') as lock:
        try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError: return
        with contextlib.closing(sqlite3.connect(STATE, timeout=5)) as state, contextlib.closing(connect_ro(ROOT/'news-feed.sqlite')) as feed, contextlib.closing(connect_ro(ROOT/'news-images/news-image-cache.sqlite')) as images:
            os.chmod(STATE, 0o600)
            state.executescript('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS outbox (source_url TEXT PRIMARY KEY, payload TEXT, status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_attempt REAL NOT NULL DEFAULT 0, last_error TEXT);')
            setting = state.execute("SELECT value FROM settings WHERE key='activated_at'").fetchone()
            if setting is None:
                state.execute("INSERT INTO settings(key,value) VALUES('activated_at',?)", (str(time.time()),)); state.commit()
                print('Publisher initialized; existing history excluded.'); return
            activated = float(setting[0]); now = time.time()
            feed.execute("ATTACH DATABASE ? AS publisher_state", (STATE.as_uri() + '?mode=ro',))
            rows = feed.execute("SELECT a.url,a.source,a.title_id,a.summary_id,a.caption_id,a.category,a.message_id FROM articles a WHERE a.state='sent' AND a.updated>=? AND NOT EXISTS (SELECT 1 FROM publisher_state.outbox o WHERE o.source_url=a.url) ORDER BY a.updated LIMIT 500", (activated,)).fetchall()
            for row in rows:
                if state.execute('SELECT 1 FROM outbox WHERE source_url=?', (row[0],)).fetchone(): continue
                image = images.execute("SELECT metadata_json FROM news_images WHERE source_url=? AND fetch_state='available'", (row[0],)).fetchone()
                try:
                    payload=prepare(row, json.loads(image[0]) if image else {})
                    state.execute("INSERT OR IGNORE INTO outbox(source_url,payload,status) VALUES(?,?,'queued')", (row[0],json.dumps(payload,ensure_ascii=False)))
                except (ValueError,TypeError,json.JSONDecodeError):
                    state.execute("INSERT OR IGNORE INTO outbox(source_url,status,last_error) VALUES(?,'invalid','missing_required_data')",(row[0],))
            state.commit()
            queued=state.execute("SELECT source_url,payload,attempts FROM outbox WHERE status='queued' AND next_attempt<=? ORDER BY rowid LIMIT 10",(now,)).fetchall()
            for source,payload,attempts in queued:
                request=urllib.request.Request(ENDPOINT,data=payload.encode(),headers={'Authorization':'Bearer '+secret,'Content-Type':'application/json'},method='POST')
                try:
                    with urllib.request.urlopen(request,timeout=15) as response: result=json.load(response)
                    if result.get('ok') is not True: raise ValueError('invalid_receipt')
                    state.execute("UPDATE outbox SET status='sent',payload=NULL,last_error=NULL WHERE source_url=?",(source,))
                except urllib.error.HTTPError as exc:
                    if exc.code in (400,413):
                        state.execute("UPDATE outbox SET status='failed',last_error=? WHERE source_url=?",('http_'+str(exc.code),source))
                    else:
                        state.execute("UPDATE outbox SET attempts=attempts+1,next_attempt=?,last_error=? WHERE source_url=?",(now+min(3600,60*2**min(attempts,6)),'http_'+str(exc.code),source))
                except (OSError,ValueError,TimeoutError):
                    state.execute("UPDATE outbox SET attempts=attempts+1,next_attempt=?,last_error='network_or_receipt' WHERE source_url=?",(now+min(3600,60*2**min(attempts,6)),source))
                state.commit()
            print('Publisher checked:',len(rows),'sent:',state.execute("SELECT count(*) FROM outbox WHERE status='sent'").fetchone()[0])

if __name__ == '__main__':
    try: run()
    except Exception as exc:
        print('Publisher unavailable:',type(exc).__name__,file=sys.stderr)
        sys.exit(1)
