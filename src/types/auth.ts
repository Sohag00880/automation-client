export type Account = {
  id: string;
  username: string;
  role: "superadmin" | "admin";
  created_at: string;
};
