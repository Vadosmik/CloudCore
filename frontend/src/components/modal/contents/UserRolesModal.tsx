import { useEffect, useState, type FormEvent } from "react";
import axios from "axios";

import { assignRole, getRoles, getUser, removeRole } from "../../../service/adminService";
import type { RoleRead, UserAdminRead } from "../../../types/user";
import type { ModalContentProps } from "../types";
import Button from "../../ui/button/Button";
import { Checkbox } from "../../ui/input/Checkbox";
import { useInvalidate } from "../../../context/RefreshContext";

export default function UserRolesModal({ close, params }: ModalContentProps) {
  const rawUserId = params.get("user_id");
  const userId = rawUserId ? Number(rawUserId) : NaN;
  const isPrimaryAdmin = params.get("primary_admin") === "1";

  const [user, setUser] = useState<UserAdminRead | null>(null);
  const [roles, setRoles] = useState<RoleRead[]>([]);
  const [initialRoleIds, setInitialRoleIds] = useState<number[]>([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalidate = useInvalidate();

  useEffect(() => {
    if (!Number.isInteger(userId) || userId <= 0) {
      return;
    }

    let cancelled = false;

    Promise.all([getUser(userId), getRoles()])
      .then(([userData, rolesData]) => {
        if (cancelled) return;
        const currentIds = userData.roles.map((r) => r.id);
        setUser(userData);
        setRoles(rolesData);
        setInitialRoleIds(currentIds);
        setSelectedRoleIds(currentIds);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Error loading user roles:", err);
        setError("Could not load roles. Try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const invalidUser = !Number.isInteger(userId) || userId <= 0;

  const toggleRole = (roleId: number) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  };

  const toAdd = selectedRoleIds.filter((id) => !initialRoleIds.includes(id));
  const toRemove = initialRoleIds.filter((id) => !selectedRoleIds.includes(id));
  const hasChanges = toAdd.length > 0 || toRemove.length > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalidUser || !hasChanges) return;

    setSaving(true);
    setError(null);

    try {
      await Promise.all([
        ...toAdd.map((role_id) => assignRole({ user_id: userId, role_id })),
        ...toRemove.map((role_id) => removeRole({ user_id: userId, role_id })),
      ]);
      invalidate("users");
      close();
    } catch (err) {
      console.error("Error updating user roles:", err);
      const detail = axios.isAxiosError(err) ? err.response?.data?.detail : undefined;
      setError(typeof detail === "string" ? detail : "Could not update roles. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (invalidUser) {
    return (
      <div className="modal__form">
        <p className="modal__error">Invalid user.</p>
        <div className="modal__actions">
          <Button onClick={close}>Close</Button>
        </div>
      </div>
    );
  }

  return (
    <form className="modal__form" onSubmit={handleSubmit}>
      {loading ? (
        <p className="modal__hint">Loading roles...</p>
      ) : (
        <>
          {user && (
            <p className="modal__hint">
              {user.name} {user.surname} (@{user.username})
            </p>
          )}

          {roles.length === 0 ? (
            <p className="modal__hint">No roles available.</p>
          ) : (
            <div className="modal__chips">
              {roles.map((role) => {
                const locked = isPrimaryAdmin && role.title === "admin";
                return (
                  <Checkbox
                    key={role.id}
                    variant="chip"
                    label={role.title}
                    checked={selectedRoleIds.includes(role.id)}
                    disabled={locked}
                    onChange={() => toggleRole(role.id)}
                  />
                );
              })}
            </div>
          )}

          {isPrimaryAdmin && (
            <p className="modal__hint">Primary admin role cannot be removed.</p>
          )}
        </>
      )}

      {error && <p className="modal__error">{error}</p>}

      <div className="modal__actions">
        <Button onClick={close}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={loading || saving || !hasChanges}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>
    </form>
  );
}
