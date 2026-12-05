"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ProfileRow } from "@/types/database";

function getInitials(name: string, email: string): string {
  const cleaned = name.trim();
  if (cleaned) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

export interface CustomerProfileSettingsProps {
  profile: ProfileRow;
  emailVerified: boolean;
}

/**
 * Customer Profile & Settings form backed by Supabase profiles & Auth.
 */
export function CustomerProfileSettings({
  profile,
  emailVerified,
}: CustomerProfileSettingsProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const initials = getInitials(fullName || profile.full_name, profile.email);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setProfileError("Please enter your full name (at least 2 characters).");
      return;
    }

    if (trimmedPhone && trimmedPhone.length < 7) {
      setProfileError("Please enter a valid contact phone number or leave it blank.");
      return;
    }

    setIsSavingProfile(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: trimmedName,
          phone: trimmedPhone || null,
        })
        .eq("id", profile.id);

      if (error) {
        setProfileError(error.message || "Unable to save your profile changes.");
        return;
      }

      setProfileSuccess("Your profile changes have been saved.");
      router.refresh();
    } catch {
      setProfileError("An unexpected error occurred while saving your profile.");
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const supabase = createSupabaseBrowserClient();

      // Verify current password before applying the update
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: currentPassword,
      });

      if (signInError) {
        setPasswordError("Your current password is incorrect.");
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setPasswordError(updateError.message || "Unable to update password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Your password has been updated.");
    } catch {
      setPasswordError("An unexpected error occurred while updating your password.");
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <section>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-[32px] md:leading-[1.15]">
          Profile &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage your personal details, password, and account security.
        </p>
      </section>

      {(profileSuccess || passwordSuccess) && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-success/30 bg-success-container p-4 text-sm text-on-success-container"
        >
          <span className="font-medium">{profileSuccess ?? passwordSuccess}</span>
          <button
            type="button"
            onClick={() => {
              setProfileSuccess(null);
              setPasswordSuccess(null);
            }}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. Personal & Contact Information */}
      <section className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-primary-foreground">
              {initials}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground sm:text-xl">
                Personal &amp; contact information
              </h2>
              <p className="text-xs text-muted sm:text-sm">
                Used by rental shops for booking confirmation and delivery coordination.
              </p>
            </div>
          </div>

          <Badge variant={emailVerified ? "success" : "warning"}>
            <span
              aria-hidden="true"
              className={
                emailVerified
                  ? "h-1.5 w-1.5 rounded-full bg-success"
                  : "h-1.5 w-1.5 rounded-full bg-warning"
              }
            />
            {emailVerified ? "Email verified" : "Verification pending"}
          </Badge>
        </div>

        {profileError && (
          <div
            role="alert"
            className="rounded-[6px] bg-danger-container p-3 text-xs font-medium text-on-danger-container sm:text-sm"
          >
            {profileError}
          </div>
        )}

        <form onSubmit={handleProfileSubmit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input
            id="p-name"
            label="Full name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            required
          />

          <Input
            id="p-email"
            label="Email address"
            type="email"
            value={profile.email}
            disabled
            helperText="Login email cannot be changed directly here."
          />

          <Input
            id="p-phone"
            label="Contact phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="tabular-nums"
          />

          <Input
            id="p-member-since"
            label="Member since"
            type="text"
            value={formatDateTime(profile.created_at)}
            disabled
            className="tabular-nums"
          />

          <div className="flex justify-end pt-1 md:col-span-2">
            <Button
              type="submit"
              variant="primary"
              isLoading={isSavingProfile}
              className="w-full md:w-auto"
            >
              Save profile
            </Button>
          </div>
        </form>
      </section>

      {/* 2. Password & Security */}
      <section className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4 sm:p-6">
        <div className="border-b border-border pb-4">
          <h2 className="text-lg font-semibold text-foreground sm:text-xl">
            Password &amp; security
          </h2>
          <p className="text-xs text-muted sm:text-sm">
            Update the password used to sign in to your RENT&amp;GO account.
          </p>
        </div>

        {passwordError && (
          <div
            role="alert"
            className="rounded-[6px] bg-danger-container p-3 text-xs font-medium text-on-danger-container sm:text-sm"
          >
            {passwordError}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Input
            id="pw-cur"
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
          />

          <Input
            id="pw-new"
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            autoComplete="new-password"
          />

          <Input
            id="pw-conf"
            label="Confirm new password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            autoComplete="new-password"
          />

          <div className="flex justify-end pt-1 md:col-span-3">
            <Button
              type="submit"
              variant="outline"
              isLoading={isUpdatingPassword}
              className="w-full md:w-auto"
            >
              Update password
            </Button>
          </div>
        </form>
      </section>

      {/* 3. Sign out */}
      <section className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">Sign out</h2>
          <p className="text-xs text-muted sm:text-sm">
            End your current RENT&amp;GO session on this device.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={handleLogout}
          isLoading={isLoggingOut}
          className="w-full border-danger text-danger hover:border-danger hover:bg-danger-container/30 sm:w-auto"
        >
          Log out
        </Button>
      </section>
    </div>
  );
}
