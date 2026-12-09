export interface RoleRead {
  id: number;
  title: string;
}

export interface RoleCreate {
  title: string;
}

export interface RoleAssign {
  user_id: number;
  role_id: number;
}

export interface UserPublicRead {
  id: number;
  username: string;
  name: string;
  surname: string;
  created_at: string;
  avatar_url: string | null;
}

export interface UserMeRead extends UserPublicRead {
  email: string;
  updated_at: string;
  roles: RoleRead[];
}

export interface UserAdminRead extends UserMeRead {
  is_active: boolean;
  last_login_at: string | null;
  deleted_at: string | null;
}

// === Dane wysyłane ===
export interface UserCreate {
  username: string;
  name: string;
  surname: string;
  email: string;
  password: string;
}

export interface UserUpdate {
  username?: string;
}

export interface UserAdminUpdate extends UserUpdate {
  is_active?: boolean;
}

export interface PasswordUpdate {
  old_password: string;
  new_password: string;
}

// === Logowanie ===
export interface UserLogin {
  username_or_email: string;
  password: string;
  rememberMe?: boolean;
}

export interface Token {
  access_token: string;
  token_type: "bearer";
}

export interface AccessTokenPayload {
  sub: string;
  username: string;
  roles: string[];
  type: "access";
  iat: number;
  exp: number;
}
