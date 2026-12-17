import importlib.util, json, sqlite3, tempfile, time, unittest, urllib.error
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('publisher',Path(__file__).with_name('websekai-publisher.py'))
pub=importlib.util.module_from_spec(spec);spec.loader.exec_module(pub)
class Receipt:
 def __enter__(self):return self
 def __exit__(self,*args):pass
 def read(self,*args):return b'{"ok":true,"postId":"1"}'
class TestPublisher(unittest.TestCase):
 def test_no_historical_and_only_confirmed_once(self):
  with tempfile.TemporaryDirectory() as td:
   root=Path(td); (root/'news-images').mkdir(); token=root/'token'; token.write_text('a'*64)
   pub.ROOT=root; pub.STATE=root/'outbox.sqlite';pub.TOKEN=token
   with sqlite3.connect(root/'news-feed.sqlite') as db:
    db.execute('create table articles(url text, source text, title_id text, summary_id text, caption_id text, category text, message_id text, state text, updated real)')
    db.execute('insert into articles values(?,?,?,?,?,?,?,?,?)',('https://example.com/old','News','Old story','Old summary','x'*50,'ANIME NEWS','123456789012345','sent',time.time()-500))
   with sqlite3.connect(root/'news-images/news-image-cache.sqlite') as db:
    db.execute('create table news_images(source_url text,fetch_state text,metadata_json text)')
    db.execute('insert into news_images values(?,?,?)',('https://example.com/new','available',json.dumps({'source_image_url':'https://example.com/image.jpg'})))
   with patch.object(pub.urllib.request,'urlopen',return_value=Receipt()) as request:
    pub.run()
    self.assertEqual(request.call_count,0)
    with sqlite3.connect(root/'news-feed.sqlite') as db:
     db.execute('insert into articles values(?,?,?,?,?,?,?,?,?)',('https://example.com/new','News','New story','Summary','x'*50,'ANIME NEWS','123456789012346','sent',time.time()+1))
     db.execute('insert into articles values(?,?,?,?,?,?,?,?,?)',('https://example.com/failed','News','Failed','Summary','x'*50,'ANIME NEWS','123456789012347','review',time.time()+1))
    request.side_effect = urllib.error.URLError('offline')
    pub.run()
    with sqlite3.connect(pub.STATE) as state:
     self.assertEqual(state.execute('select status from outbox').fetchone()[0], 'queued')
     state.execute('update outbox set next_attempt=0')
    request.side_effect = None
    pub.run();pub.run()
    self.assertEqual(request.call_count,2)
    with sqlite3.connect(pub.STATE) as state:
     self.assertEqual(state.execute('select status from outbox').fetchall(), [('sent',)])
 def test_requires_verified_receipt(self):
  with self.assertRaises(ValueError):pub.prepare(('https://example.com','News','Title','Summary','x'*50,'ANIME NEWS',''), {'source_image_url':'https://example.com/a.jpg'})
if __name__=='__main__':unittest.main()
