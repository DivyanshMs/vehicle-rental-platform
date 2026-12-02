"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { resolvePostLoginRedirect } from "@/lib/auth/guards";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError || !signInData.user) {
        setError(signInError?.message ?? "Unable to sign in.");
        return;
      }

      const [{ data: profile }, { data: provider }] = await Promise.all([
        supabase
          .from("profiles")
          .select("role")
          .eq("id", signInData.user.id)
          .maybeSingle<{ role: string }>(),
        supabase
          .from("providers")
          .select("id")
          .eq("user_id", signInData.user.id)
          .maybeSingle<{ id: string }>(),
      ]);

      const target = resolvePostLoginRedirect(profile?.role, nextParam, Boolean(provider));
      router.push(target);
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Sign in to your account</CardTitle>
        <CardDescription>Access your bookings, provider portal, or admin console.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <Input
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-danger">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" isLoading={isLoading}>
            Log In
          </Button>
        </form>
        <div className="mt-4 flex items-center justify-between text-xs text-muted">
          <Link href="/forgot-password" className="hover:text-foreground hover:underline">
            Forgot password?
          </Link>
          <Link href="/register" className="hover:text-foreground hover:underline">
            Create customer account
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
