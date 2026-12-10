 "use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError("");

    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
        callbackURL: "/admin",
      });

      if (result.error) {
        setError("Email atau kata sandi tidak sesuai.");
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi layanan autentikasi. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-login-form" onSubmit={handleSubmit}>
      <label className="admin-login-label" htmlFor="admin-email">Email administrator</label>
      <input
        id="admin-email"
        className="admin-login-input"
        type="email"
        name="email"
        autoComplete="username"
        inputMode="email"
        maxLength={254}
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="admin@example.com"
      />

      <label className="admin-login-label" htmlFor="admin-password">Kata sandi</label>
      <input
        id="admin-password"
        className="admin-login-input"
        type="password"
        name="password"
        autoComplete="current-password"
        minLength={8}
        maxLength={128}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Masukkan kata sandi"
      />

      {error ? <p className="admin-login-error" role="alert">{error}</p> : null}

      <button className="admin-login-button" type="submit" disabled={pending}>
        {pending ? <LoaderCircle size={16} className="admin-login-spinner" /> : <LockKeyhole size={16} />}
        {pending ? "Memeriksa..." : "Masuk ke workspace"}
      </button>
    </form>
  );
}
