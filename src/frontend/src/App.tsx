import { Toaster } from "@/components/ui/sonner";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { UserProfile } from "./backend.d";
import Dashboard from "./components/Dashboard";
import LoginScreen from "./components/LoginScreen";
import { useActor } from "./hooks/useActor";
import { useInternetIdentity } from "./hooks/useInternetIdentity";

export default function App() {
  const { identity, isInitializing } = useInternetIdentity();
  const { actor, isFetching: actorFetching } = useActor();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    if (!identity || !actor || actorFetching) return;
    const userId = identity.getPrincipal().toString();
    setProfileLoading(true);
    actor
      .createOrUpdateUser(userId)
      .then(() => actor.getCallerUserProfile())
      .then(setUserProfile)
      .catch(console.error)
      .finally(() => setProfileLoading(false));
  }, [identity, actor, actorFetching]);

  // Handle payment success/cancel query params
  useEffect(() => {
    if (!identity || !actor || actorFetching) return;
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    if (payment === "success") {
      toast.success("Payment successful! Premium features unlocked.");
      const userId = identity.getPrincipal().toString();
      actor.setUserPremium(userId).then(() => {
        actor.getCallerUserProfile().then(setUserProfile);
      });
      window.history.replaceState({}, "", window.location.pathname);
    } else if (payment === "cancel") {
      toast.error("Payment cancelled.");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [identity, actor, actorFetching]);

  if (isInitializing || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-muted-foreground text-sm">
            Initializing AssetGuard AI...
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Toaster position="top-right" theme="dark" />
      {!identity ? (
        <LoginScreen />
      ) : (
        <Dashboard
          identity={identity}
          userProfile={userProfile}
          actor={actor}
        />
      )}
    </>
  );
}
