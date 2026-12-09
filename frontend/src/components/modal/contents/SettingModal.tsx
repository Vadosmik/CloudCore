import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";

import type { ModalContentProps } from "../types";
import type { UserMeRead } from "../../../types/user";
import Button from "../../ui/button/Button";
import { Input } from "../../ui/input/Input";
import { useInvalidate } from "../../../context/RefreshContext";
import { getTokenPayload } from "../../../service/token";
import { refreshAccessToken } from "../../../service/api";
import { changeMyPassword, getMyProfile, updateMyProfile } from "../../../service/userService";

export default function SettingModal({ close }: ModalContentProps) {
  const invalidate = useInvalidate();
  const initialUsername = getTokenPayload()?.username ?? "";

  const [profile, setProfile] = useState<UserMeRead | null>(null);
  const [currentUsername, setCurrentUsername] = useState(initialUsername);
  const [username, setUsername] = useState(initialUsername);
  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getMyProfile()
      .then((data) => {
        if (cancelled) return;
        setProfile(data);
        setCurrentUsername(data.username);
        setUsername(data.username);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const trimmedUsername = username.trim();
  const usernameUnchanged = !trimmedUsername || trimmedUsername === currentUsername;

  const handleUsernameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (usernameUnchanged) return;

    setSavingUsername(true);
    setUsernameError(null);
    setUsernameSuccess(null);

    try {
      const updated = await updateMyProfile({ username: trimmedUsername });
      setCurrentUsername(updated.username);
      setUsername(updated.username);
      try {
        await refreshAccessToken();
      } catch {
        // Jeśli refresh cookie jest niedostępne, dane w bazie i tak są zaktualizowane
      }
      invalidate("user");
      setUsernameSuccess("Username updated.");
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 409) {
        setUsernameError("This username is already taken.");
      } else if (status === 422) {
        setUsernameError("Invalid or reserved username.");
      } else {
        setUsernameError("Could not update username. Try again.");
      }
    } finally {
      setSavingUsername(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    if (oldPassword === newPassword) {
      setPasswordError("New password must be different from the current password.");
      return;
    }

    setSavingPassword(true);

    try {
      await changeMyPassword({
        old_password: oldPassword,
        new_password: newPassword,
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated.");
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 400) {
        setPasswordError("Current password is incorrect.");
      } else if (status === 422) {
        setPasswordError("Password does not meet requirements (min. 8 characters).");
      } else {
        setPasswordError("Could not change password. Try again.");
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="modal__form">
      {profile && (
        <div className="modal__profile">
          <span className="modal__profile-name">
            {profile.name} {profile.surname}
          </span>
          <span className="modal__profile-email">{profile.email}</span>
          {profile.roles.length > 0 && (
            <div className="modal__profile-roles">
              {profile.roles.map((role) => (
                <span key={role.id} className="modal__badge">
                  {role.title}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <form className="modal__form" onSubmit={handleUsernameSubmit}>
        <span className="modal__label">Profile</span>

        <Input
          label="Username"
          name="username"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setUsernameError(null);
            setUsernameSuccess(null);
          }}
          minLength={3}
          maxLength={20}
          pattern="^[a-zA-Z0-9_]+$"
          title="3–20 letters, numbers and underscores only"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />

        {usernameError && <p className="modal__error">{usernameError}</p>}
        {usernameSuccess && <p className="modal__success">{usernameSuccess}</p>}

        <div className="modal__section-actions">
          <Button
            type="submit"
            variant="primary"
            disabled={savingUsername || usernameUnchanged}
          >
            {savingUsername ? "Saving..." : "Update username"}
          </Button>
        </div>
      </form>

      <hr className="modal__divider" />

      <form className="modal__form" onSubmit={handlePasswordSubmit}>
        <span className="modal__label">Change password</span>

        <Input
          label="Current password"
          name="old_password"
          type="password"
          value={oldPassword}
          onChange={(e) => {
            setOldPassword(e.target.value);
            setPasswordError(null);
            setPasswordSuccess(null);
          }}
          autoComplete="current-password"
          required
        />

        <Input
          label="New password"
          name="new_password"
          type="password"
          value={newPassword}
          onChange={(e) => {
            setNewPassword(e.target.value);
            setPasswordError(null);
            setPasswordSuccess(null);
          }}
          minLength={8}
          autoComplete="new-password"
          required
        />

        <Input
          label="Confirm new password"
          name="confirm_password"
          type="password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            setPasswordError(null);
            setPasswordSuccess(null);
          }}
          minLength={8}
          autoComplete="new-password"
          required
        />

        {passwordError && <p className="modal__error">{passwordError}</p>}
        {passwordSuccess && <p className="modal__success">{passwordSuccess}</p>}

        <div className="modal__section-actions">
          <Button
            type="submit"
            variant="primary"
            disabled={savingPassword || !oldPassword || !newPassword || !confirmPassword}
          >
            {savingPassword ? "Updating..." : "Update password"}
          </Button>
        </div>
      </form>

      <div className="modal__actions">
        <Button onClick={close}>Close</Button>
      </div>
    </div>
  );
}
