 "use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function ChangePasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError("");
    setSuccess("");

    if (newPassword.length < 8 || newPassword.length > 128) {
      setError("Password baru harus terdiri dari 8–128 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password baru tidak sama.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Password baru harus berbeda dari password saat ini.");
      return;
    }

    setPending(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });

      if (result.error) {
        const code = result.error.code;
        if (code === "INVALID_PASSWORD" || result.error.status === 401) {
          setError("Password saat ini tidak benar.");
        } else {
          setError("Password gagal diubah. Periksa password saat ini dan coba lagi.");
        }
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Password berhasil diperbarui. Sesi login di perangkat lain telah dicabut.");
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi layanan autentikasi. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="admin-settings-grid">
      <section className="admin-panel admin-password-panel">
        <div className="admin-settings-card-heading">
          <span><KeyRound size={17} /></span>
          <div>
            <h2 className="admin-panel-title">Ganti password</h2>
            <p>Gunakan password saat ini untuk mengatur password baru akun administrator.</p>
          </div>
        </div>

        <form className="admin-password-form" onSubmit={handleSubmit}>
          <div className="admin-form-field">
            <label htmlFor="current-password">Password saat ini</label>
            <input
              id="current-password"
              className="admin-input"
              type="password"
              autoComplete="current-password"
              minLength={8}
              maxLength={128}
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </div>

          <div className="admin-form-field">
            <label htmlFor="new-password">Password baru</label>
            <input
              id="new-password"
              className="admin-input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              aria-describedby="password-policy"
            />
            <span className="admin-field-hint" id="password-policy">Minimal 8 dan maksimal 128 karakter.</span>
          </div>

          <div className="admin-form-field">
            <label htmlFor="confirm-password">Konfirmasi password baru</label>
            <input
              id="confirm-password"
              className="admin-input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </div>

          {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
          {success ? <p className="admin-form-success" role="status">{success}</p> : null}

          <button className="admin-button admin-button-primary" type="submit" disabled={pending}>
            {pending ? <LoaderCircle size={15} className="admin-login-spinner" /> : <KeyRound size={15} />}
            {pending ? "Memperbarui..." : "Perbarui password"}
          </button>
        </form>
      </section>

      <aside className="admin-panel admin-password-security">
        <span className="admin-security-icon"><ShieldCheck size={19} /></span>
        <h2 className="admin-panel-title">Perlindungan akun</h2>
        <ul>
          <li>Password diverifikasi oleh Better Auth di server.</li>
          <li>Password baru di-hash sebelum disimpan.</li>
          <li>Sesi aktif di perangkat lain dicabut setelah password berhasil diganti.</li>
          <li>Registrasi akun publik tetap dinonaktifkan.</li>
        </ul>
        <p>Jangan gunakan password yang sama dengan akun email atau layanan lainnya.</p>
      </aside>
    </div>
  );
}
