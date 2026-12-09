import { NavLink, useNavigate } from "react-router";

import { useState, useEffect, useCallback, useRef } from "react";
import "./input/Input.css";
import "./Sidebar.css";

import { getDashboards } from "../../service/dashboardService";
import { getTokenPayload } from "../../service/token";
import { logout } from "../../service/authService";
import { useInvalidate, useVersion } from "../../context/RefreshContext";
import { useHashModal } from "../modal/useHashModal";
import { applyTheme, getTheme, type Theme } from "../../utils/theme";

import {
  FiSettings,
  FiUser,
  FiUsers,
  FiLink,
  FiPlus,
  FiLogIn,
  FiLogOut,
  FiSun,
  FiMoon,
  FiSliders,
} from "react-icons/fi";
import IconButton from "./button/IconButton";
import Button from "./button/Button";
import type { DashboardListItem } from "../../types/dashboards";

interface SidebarProps {
  isOpen?: boolean; // tylko mobile: czy panel jest wysunięty
}

// klasa linku w menu: aktywny link dostaje modyfikator --active
const navItemClass = ({ isActive }: { isActive: boolean }) =>
  `sidebar__item ${isActive ? "sidebar__item--active" : ""}`;

export default function Sidebar({ isOpen = false }: SidebarProps) {
  const dashboardsVersion = useVersion("dashboards");
  const userVersion = useVersion("user");
  const invalidate = useInvalidate();
  const navigate = useNavigate();
  const { open } = useHashModal();

  const user = getTokenPayload();
  const [dashboards, setDashboards] = useState<DashboardListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<Theme>(getTheme);
  const footerRef = useRef<HTMLDivElement>(null);

  const isForbidden = !user?.roles?.includes("admin");

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleThemeChange = (dark: boolean) => {
    const next: Theme = dark ? "dark" : "light";
    setTheme(next);
    applyTheme(next);
  };

  const handleOpenSettings = () => {
    setMenuOpen(false);
    open("setting");
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    navigate("/");
    await logout();
    invalidate("user");
  };

  const loadDashboards = useCallback(async () => {
    if (!user) return;

    setLoadError(false);
    try {
      const data = await getDashboards();
      setDashboards(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error loading dashboards:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboards();
  }, [dashboardsVersion, userVersion, loadDashboards]);

  return (
    <aside id="sidebar" className={`sidebar ${isOpen ? "sidebar--open" : ""}`}>
      <div className="sidebar__header">
        <NavLink to="/" className="sidebar__logo">
          <span>⌘</span> CloudCore
        </NavLink>
      </div>

      <div className="sidebar__content">
        {!isForbidden && (
          <>
            <div className="sidebar__section">
              <span className="sidebar__section-title">Admin</span>
            </div>

            <NavLink to="/users" className={navItemClass}>
              <FiUsers />
              <span>Users</span>
            </NavLink>

            <NavLink to="/connections" className={navItemClass}>
              <FiLink />
              <span>Connections</span>
            </NavLink>
            <div className="sidebar__section">
              <span className="sidebar__section-title">Dashboards</span>

              <IconButton
                title="Add dashboard"
                icon={<FiPlus />}
                onClick={() => open("add-dashboard")}
              />
            </div>
          </>
        )}

        {loading && <p className="sidebar__message">Loading...</p>}
        {loadError && (
          <button type="button" className="sidebar__item" onClick={loadDashboards}>
            <span>Could not load. Retry</span>
          </button>
        )}
        {dashboards.map((item) => (
          <NavLink key={item.id} to={`/dashboards/${item.id}`} className={navItemClass}>
            <span>{item.title}</span>
          </NavLink>
        ))}
      </div>

      <div className="sidebar__footer" ref={footerRef}>
        {user ? (
          <>
            {menuOpen && (
              <div className="sidebar__menu" role="menu" aria-label="User menu">
                <label className="sidebar__menu-item checkbox checkbox--switch">
                  {theme === "dark" ? (
                    <FiMoon className="sidebar__menu-icon" />
                  ) : (
                    <FiSun className="sidebar__menu-icon" />
                  )}
                  <span className="sidebar__menu-label">Dark theme</span>
                  <input
                    type="checkbox"
                    className="checkbox__control"
                    checked={theme === "dark"}
                    onChange={(e) => handleThemeChange(e.target.checked)}
                  />
                </label>

                <button
                  type="button"
                  role="menuitem"
                  className="sidebar__menu-item"
                  onClick={handleOpenSettings}
                >
                  <FiSliders className="sidebar__menu-icon" />
                  <span className="sidebar__menu-label">Settings</span>
                </button>

                <hr className="sidebar__menu-divider" />

                <button
                  type="button"
                  role="menuitem"
                  className="sidebar__menu-item sidebar__menu-item--danger"
                  onClick={handleLogout}
                >
                  <FiLogOut className="sidebar__menu-icon" />
                  <span className="sidebar__menu-label">Log out</span>
                </button>
              </div>
            )}

            <div className="sidebar__user">
              <FiUser className="sidebar__avatar" />
              <span>{user.username}</span>
            </div>
            <IconButton
              rotateOnHover
              title="Settings"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              icon={<FiSettings />}
              onClick={() => setMenuOpen((prev) => !prev)}
            />
          </>
        ) : (
          <Button variant="primary" onClick={() => open("login")}>
            <FiLogIn /> Log in
          </Button>
        )}
      </div>
    </aside>
  );
}

// ┌──────────────────────────────┬──────────────────────────────────────────────────────────────┐
// │ CloudeCore                   │  📊 Produkcja (CPU & RAM)                       [ Odśwież 🔄]│
// │ ───────────────────────────  ├──────────────────────────────────────────────────────────────┤
// │  DASHBOARDS                  │                                                              │
// │                              │  ┌──────────────────────────┐    ┌──────────────────────────┐│
// │  📊 Produkcja (CPU & RAM)    │  │ AWS EC2 - CPU Usage      │    │ AWS EC2 - RAM Usage      ││
// │  📊 Bazy Danych GCP          │  │  100%|                   │    │  100%|                   ││
// │  📊 Rachunki AWS             │  │   50%|   /~\             │    │   50%|   /---\           ││
// │                              │  │    0%|__/   \________    │    │    0%|__/     \________  ││
// │                              │  └──────────────────────────┘    └──────────────────────────┘│
// │                              │                                                              │
// │                              │  ┌──────────────────────────┐    ┌──────────────────────────┐│
// │                              │  │ GCP PostgreSQL Ops/s     │    │ Network I/O (MB/s)       ││
// │                              │  │  100%|                   │    │  100%|                   ││
// │                              │  │   50%|  /\_/\            │    │   50%|   /\              ││
// │                              │  │    0%|_/     \_______    │    │    0%|__/  \_____________││
// │                              │  └──────────────────────────┘    └──────────────────────────┘│
// │ ───────────────────────────  │                                                              │
// │ [👤 Admin]               ⚙️  │                                                              │
// └──────────────────────────────┴──────────────────────────────────────────────────────────────┘
