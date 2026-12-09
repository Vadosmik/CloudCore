import { useCallback, useEffect, useState } from "react";
import "./UsersPage.css";

import { getUsers, deleteUser, updateUser } from "../service/adminService";
import type { UserAdminRead } from "../types/user";
import { formatDate, formatRelative } from "../utils/date";
import { useHashModal } from "../components/modal/useHashModal";

import { FiLock, FiPlus, FiShield, FiTag, FiTrash, FiUnlock } from "react-icons/fi";
import IconButton from "../components/ui/button/IconButton";
import { useInvalidate, useVersion } from "../context/RefreshContext";
import Button from "../components/ui/button/Button";

export default function UsersPage() {
  const usersVersion = useVersion("users");
  const { open } = useHashModal();
  const invalidate = useInvalidate();

  const [users, setUsers] = useState<UserAdminRead[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoadError(false);
    try {
      const data = await getUsers();
      setUsers(data);
    } catch (err) {
      console.error("Error loading users:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [usersVersion, loadUsers]);

  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  const primaryAdminId = users.find((u) => u.roles.some((r) => r.title === "admin"))?.id;

  const handleToggleActive = async (user: UserAdminRead) => {
    if (user.id === primaryAdminId) return;
    const action = user.is_active ? "Block" : "Unblock";
    if (!window.confirm(`${action} "${user.name} ${user.surname}"?`)) return;

    setBusyUserId(user.id);
    try {
      await updateUser(user.id, { is_active: !user.is_active });
      invalidate("users");
    } catch (error) {
      console.error("Error updating user status:", error);
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDelete = async (user: UserAdminRead) => {
    if (user.id === primaryAdminId) return;
    if (!window.confirm(`Delete "${user.name}"?`)) return;

    try {
      await deleteUser(user.id);
      invalidate("users");
    } catch (error) {
      console.error("Error deleting user:", error);
    }
  };

  return (
    <div className="page users-page">
      <header className="page__header">
        <h1 className="page__title">Users</h1>
        <div className="users-page__actions">
          <IconButton
            title="Manage system roles"
            icon={<FiTag />}
            onClick={() => open("manage-roles")}
          />
          <IconButton title="Add user" icon={<FiPlus />} onClick={() => open("add-user")} />
        </div>
      </header>

      {loading ? (
        <p className="page__message">Loading users...</p>
      ) : loadError ? (
        <div className="page__message">
          <p>Could not load your users.</p>
          <Button onClick={loadUsers}>Try again</Button>
        </div>
      ) : users.length === 0 ? (
        <div className="page__empty">
          <h2>No users yet</h2>
          <Button variant="primary" onClick={() => open("add-user")}>
            <FiPlus />
            Add your first user
          </Button>
        </div>
      ) : (
        <div className="users-page__list">
          {users.map((user) => {
            const isPrimaryAdmin = user.id === primaryAdminId;
            return (
              <div key={user.id} className="users-page__item">
                <div className="users-page__info">
                  <div className="users-page__heading">
                    <span className="users-page__name">
                      {user.name} {user.surname}
                    </span>
                    <span className="users-page__username">@{user.username}</span>
                    <span
                      className={`users-page__status ${
                        user.is_active ? "users-page__status--active" : "users-page__status--blocked"
                      }`}
                    >
                      {user.is_active ? "Active" : "Blocked"}
                    </span>
                  </div>

                  <span className="users-page__email">{user.email}</span>

                  <div className="users-page__details">
                    {user.roles.map((role) => (
                      <span key={role.id} className="users-page__role">
                        {role.title}
                      </span>
                    ))}
                    <span>
                      Last login: {user.last_login_at ? formatRelative(user.last_login_at) : "never"}
                    </span>
                    <span>Created: {formatDate(user.created_at)}</span>
                  </div>
                </div>

                <div className="users-page__actions">
                  <IconButton
                    title="Manage roles"
                    icon={<FiShield />}
                    onClick={() =>
                      open("user-roles", {
                        user_id: String(user.id),
                        ...(isPrimaryAdmin ? { primary_admin: "1" } : {}),
                      })
                    }
                  />
                  <IconButton
                    title={
                      isPrimaryAdmin
                        ? "Primary admin cannot be blocked"
                        : user.is_active
                          ? "Block user"
                          : "Unblock user"
                    }
                    icon={user.is_active ? <FiLock /> : <FiUnlock />}
                    disabled={isPrimaryAdmin || busyUserId === user.id}
                    onClick={() => handleToggleActive(user)}
                  />
                  <IconButton
                    variant="danger"
                    title={isPrimaryAdmin ? "Primary admin cannot be deleted" : "Delete user"}
                    icon={<FiTrash />}
                    disabled={isPrimaryAdmin || busyUserId === user.id}
                    onClick={() => handleDelete(user)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
