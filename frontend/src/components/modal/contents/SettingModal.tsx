import { useState, type FormEvent } from "react";

// import { createDashboard } from "../../../service/dashboardService";
import type { ModalContentProps } from "../types";
import Button from "../../ui/button/Button";
import { useInvalidate } from "../../../context/RefreshContext";
import { logout } from "../../../service/authService";
import { useNavigate } from "react-router-dom";
import { Checkbox } from "../../ui/input/Checkbox";
import { applyTheme, getTheme, type Theme } from "../../../utils/theme";

export default function SettingModal({ close }: ModalContentProps) {
  // const [title, setTitle] = useState("");

  // wartość `saving` wróci razem z przyciskiem Save (TODO niżej); na razie tylko setter
  const [, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(getTheme);
  const navigate = useNavigate();
  const invalidate = useInvalidate();

  const handleThemeChange = (dark: boolean) => {
    const next: Theme = dark ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
  };

  // TODO(user-service): Save/Cancel wyłączone — handleSubmit, saving i error zostają
  // pod przyszłe ustawienia użytkownika; motyw zapisuje się od razu (applyTheme)
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    // if (!title.trim()) return;

    setSaving(true);
    setError(null);

    try {
      // TODO(user-service): await updateSettings({ ... });
      invalidate("user");
      close();
    } catch (error) {
      console.error("Error save changes:", error);
      setError("Could not save the changes. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    navigate("/");
    await logout();
    invalidate("user");
  };

  return (
    <form className="modal__form" onSubmit={handleSubmit}>
      <Checkbox
        label="Dark mode"
        variant="switch"
        checked={theme === "dark"}
        onChange={(e) => handleThemeChange(e.target.checked)}
      />

      {error && <p className="modal__error">{error}</p>}

      <div className="modal__actions">
        <Button variant="danger" className="modal__actions-start" onClick={handleLogout}>
          Log out
        </Button>

        {/* <Button onClick={close}>Cancel</Button>
        || !title.trim()
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </Button> */}
      </div>
    </form>
  );
}
