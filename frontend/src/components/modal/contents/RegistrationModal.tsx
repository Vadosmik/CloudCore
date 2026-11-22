import { useState, type ChangeEvent, type FormEvent } from "react";
import axios from "axios";

import { register } from "../../../service/authService";
import type { UserCreate } from "../../../types/user";
import type { ModalContentProps } from "../types";
import { Input } from "../../ui/input/Input";
import Button from "../../ui/button/Button";
import { useInvalidate } from "../../../context/RefreshContext";

export default function RegistrationModal({ close }: ModalContentProps) {
  const invalidate = useInvalidate();
  const [form, setForm] = useState<UserCreate>({
    username: "",
    name: "",
    surname: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      await register({ ...form });
      invalidate("users");
      close();
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 409) setError("This username or email is already taken.");
      else if (status === 422) setError("Some fields are invalid. Check the form and try again.");
      else if (status === 429) setError("Too many attempts. Try again in a minute.");
      else setError("Could not create the account. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="modal__form" onSubmit={handleSubmit}>
      <Input
        label="Username"
        name="username"
        value={form.username}
        onChange={handleChange}
        minLength={3}
        maxLength={20}
        pattern="^[a-zA-Z0-9_]+$"
        title="Letters, numbers and underscores only"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus
        required
      />

      <Input
        label="Name"
        name="name"
        value={form.name}
        onChange={handleChange}
        minLength={3}
        maxLength={20}
        pattern="^[a-zA-Z0-9_]+$"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
      />

      <Input
        label="Surname"
        name="surname"
        value={form.surname}
        onChange={handleChange}
        minLength={3}
        maxLength={20}
        pattern="^[a-zA-Z0-9_]+$"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
      />

      <Input
        label="Email"
        name="email"
        type="email"
        value={form.email}
        onChange={handleChange}
        autoComplete="email"
        required
      />

      <Input
        label="Password"
        name="password"
        type="password"
        value={form.password}
        onChange={handleChange}
        minLength={8}
        autoComplete="new-password"
        required
      />

      {error && <p className="modal__error">{error}</p>}

      <div className="modal__actions">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Registering..." : "Register"}
        </Button>
      </div>
    </form>
  );
}
