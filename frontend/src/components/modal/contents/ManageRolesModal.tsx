import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";
import { FiPlus, FiTrash } from "react-icons/fi";

import { createRole, deleteRole, getRoles } from "../../../service/adminService";
import type { RoleRead } from "../../../types/user";
import type { ModalContentProps } from "../types";
import Button from "../../ui/button/Button";
import IconButton from "../../ui/button/IconButton";
import { Input } from "../../ui/input/Input";
import { useInvalidate } from "../../../context/RefreshContext";

export default function ManageRolesModal({ close }: ModalContentProps) {
  const invalidate = useInvalidate();

  const [roles, setRoles] = useState<RoleRead[]>([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getRoles()
      .then((data) => {
        if (!cancelled) setRoles(data);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Error loading roles:", err);
        setError("Could not load roles. Try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const trimmed = title.trim();

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (trimmed.length < 2) return;

    setSaving(true);
    setError(null);

    try {
      const created = await createRole({ title: trimmed });
      setRoles((prev) => [...prev, created]);
      setTitle("");
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 400) {
        setError("A role with this name already exists.");
      } else if (status === 422) {
        setError("Role name must be 2–50 characters.");
      } else {
        setError("Could not create the role. Try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (role: RoleRead) => {
    if (role.title === "admin") return;
    if (!window.confirm(`Delete role "${role.title}"? It will be removed from all users.`)) return;

    setDeletingId(role.id);
    setError(null);

    try {
      await deleteRole(role.id);
      setRoles((prev) => prev.filter((r) => r.id !== role.id));
      invalidate("users");
    } catch (err) {
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setError(typeof detail === "string" ? detail : "Could not delete the role.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="modal__form">
      <form className="modal__inline-form" onSubmit={handleCreate}>
        <Input
          label="New role"
          placeholder="e.g. viewer, operator"
          value={title}
          minLength={2}
          maxLength={50}
          onChange={(e) => {
            setTitle(e.target.value);
            setError(null);
          }}
          required
        />
        <Button type="submit" variant="primary" disabled={saving || trimmed.length < 2}>
          <FiPlus />
          {saving ? "Adding..." : "Add"}
        </Button>
      </form>

      {error && <p className="modal__error">{error}</p>}

      {loading ? (
        <p className="modal__hint">Loading roles...</p>
      ) : roles.length === 0 ? (
        <p className="modal__hint">No roles yet.</p>
      ) : (
        <div className="modal__list">
          {roles.map((role) => {
            const isSystem = role.title === "admin";
            return (
              <div key={role.id} className="modal__list-item">
                <div className="modal__list-info">
                  <span>{role.title}</span>
                  {isSystem && <span className="modal__badge">system</span>}
                </div>
                <IconButton
                  variant="danger"
                  title={isSystem ? "System role cannot be deleted" : `Delete role "${role.title}"`}
                  icon={<FiTrash />}
                  disabled={isSystem || deletingId === role.id}
                  onClick={() => handleDelete(role)}
                />
              </div>
            );
          })}
        </div>
      )}

      <div className="modal__actions">
        <Button onClick={close}>Close</Button>
      </div>
    </div>
  );
}
