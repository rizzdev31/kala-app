import React from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { AdminLoginForm } from "@/components/AdminLoginForm";

export default function AdminLoginPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader currentPath="admin-login" />
      <main id="main-content">
        <AdminLoginForm />
      </main>
    </div>
  );
}
