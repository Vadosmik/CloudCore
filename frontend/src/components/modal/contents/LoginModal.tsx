import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import axios from "axios";

import { useInvalidate } from "../../../context/RefreshContext";
import { login } from "../../../service/authService";
import type { UserLogin } from "../../../types/user";
import type { ModalContentProps } from "../types";
import { Input } from "../../ui/input/Input";
import Button from "../../ui/button/Button";
import { Checkbox } from "../../ui/input/Checkbox";

export default function LoginModal({ close }: ModalContentProps) {
  const [form, setForm] = useState<UserLogin>({
    username_or_email: "",
    password: "",
    rememberMe: false,
  });
  const invalidate = useInvalidate();

  const [error, setError] = useState<string | null>(null);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, type, value, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    try {
      const { access_token } = await login(form);
      localStorage.setItem("access_token", access_token);
      window.dispatchEvent(new Event("auth-changed"));
      invalidate("user");
      invalidate("dashboards");
      close();
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;

      if (status === 401) {
        setError("Incorrect username/email or password.");
      } else if (status === 403) {
        setError("This account is frozen.");
      } else if (status === 429) {
        setError("Too many attempts. Try again in a minute.");
      } else {
        setError("Could not log in. Try again.");
      }
    }
  };

  return (
    <form className="modal__form" onSubmit={handleSubmit}>
      <Input
        label="Username or email"
        name="username_or_email"
        type="text"
        value={form.username_or_email}
        onChange={handleChange}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus
        required
      />

      <Input
        label="Password"
        name="password"
        type="password"
        value={form.password}
        onChange={handleChange}
        autoComplete="current-password"
        required
      />

      <Checkbox
        label="Remember me"
        name="rememberMe"
        checked={form.rememberMe}
        onChange={handleChange}
      />

      {error && <p className="modal__error">{error}</p>}

      <Button type="submit" variant="primary">
        Enter
      </Button>
    </form>
  );
}
