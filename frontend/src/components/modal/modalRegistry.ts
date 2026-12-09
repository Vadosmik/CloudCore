import type { ComponentType } from "react";
import type { ModalContentProps } from "./types";

import AddConnectionModal from "./contents/AddConnectionModal";
import AddDashboardModal from "./contents/AddDashboardModal";
import ChartFormModal from "./contents/ChartFormModal";
import SettingModal from "./contents/SettingModal";
import LoginModal from "./contents/LoginModal";
import RegistrationModal from "./contents/RegistrationModal";
import UserRolesModal from "./contents/UserRolesModal";
import ManageRolesModal from "./contents/ManageRolesModal";

export const modalRegistry: Record<
  string,
  { title: string; Content: ComponentType<ModalContentProps> }
> = {
  login: { title: "Login", Content: LoginModal },
  "add-user": { title: "Add user", Content: RegistrationModal },
  "user-roles": { title: "Manage roles", Content: UserRolesModal },
  "manage-roles": { title: "Manage roles", Content: ManageRolesModal },
  "add-connection": { title: "Add connection", Content: AddConnectionModal },
  "add-dashboard": { title: "Add dashboard", Content: AddDashboardModal },
  "add-chart": { title: "Add chart", Content: ChartFormModal },
  "edit-chart": { title: "Edit chart", Content: ChartFormModal },
  setting: { title: "Settings", Content: SettingModal },
};
