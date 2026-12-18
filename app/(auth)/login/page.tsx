import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { LoginForm } from "@/components/auth/login-form";
import { LoginHelp } from "./_components/login-help";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <Suspense
        fallback={
          <AuthCard title="Sign in to Vault" description="One password signs you in and unlocks your vault.">
            <AuthFormSkeleton />
          </AuthCard>
        }
      >
        <LoginForm />
      </Suspense>
      <LoginHelp />
    </>
  );
}
