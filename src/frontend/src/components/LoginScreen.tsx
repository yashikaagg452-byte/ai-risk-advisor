import { Button } from "@/components/ui/button";
import { BarChart3, Lock, Shield, TrendingUp } from "lucide-react";
import { motion } from "motion/react";
import { useInternetIdentity } from "../hooks/useInternetIdentity";

export default function LoginScreen() {
  const { login, isLoggingIn } = useInternetIdentity();

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left panel */}
      <div className="hidden lg:flex w-1/2 flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[oklch(0.16_0.03_250)] to-[oklch(0.10_0.02_250)]" />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "radial-gradient(circle at 30% 50%, oklch(0.82 0.15 85 / 0.06) 0%, transparent 60%)",
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary" />
          </div>
          <span className="text-xl font-bold text-foreground">
            AssetGuard AI
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
          className="relative z-10 space-y-8"
        >
          <div>
            <h1 className="text-4xl font-bold text-foreground leading-tight mb-4">
              Smart Risk Analysis
              <br />
              <span className="text-primary">for Serious Investors</span>
            </h1>
            <p className="text-muted-foreground text-lg leading-relaxed">
              Get AI-powered scenario analysis, bull/bear case modeling, and
              risk scoring — all in a natural conversation.
            </p>
          </div>

          <div className="space-y-4">
            {[
              {
                icon: TrendingUp,
                title: "Multi-Scenario Analysis",
                desc: "Bull, base & bear case breakdowns for every investment",
              },
              {
                icon: BarChart3,
                title: "Risk Scoring",
                desc: "Quantified risk metrics with plain-English explanations",
              },
              {
                icon: Lock,
                title: "Premium Asset Classes",
                desc: "Crypto, real estate, bonds & commodities for premium users",
              },
            ].map(({ icon: Icon, title, desc }, i) => (
              <motion.div
                key={title}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
                className="flex items-start gap-4"
              >
                <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="font-semibold text-foreground text-sm">
                    {title}
                  </p>
                  <p className="text-muted-foreground text-sm">{desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="relative z-10 text-xs text-muted-foreground"
        >
          ⚠️ All analysis is for informational purposes only. Not financial
          advice.
        </motion.p>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="w-full max-w-md space-y-8"
        >
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 justify-center">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <span className="text-xl font-bold">AssetGuard AI</span>
          </div>

          <div className="text-center lg:text-left">
            <h2 className="text-3xl font-bold text-foreground">Welcome back</h2>
            <p className="text-muted-foreground mt-2">
              Sign in to access your risk advisor
            </p>
          </div>

          <div className="bg-card border border-border rounded-xl p-8 space-y-6 shadow-card">
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Secure Authentication
              </p>
              <p className="text-sm text-muted-foreground">
                AssetGuard uses Internet Identity for secure, password-free
                authentication. Your data stays private and under your control.
              </p>
            </div>

            <Button
              data-ocid="login.primary_button"
              onClick={login}
              disabled={isLoggingIn}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold h-12 text-base gold-glow"
            >
              {isLoggingIn ? (
                <>
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                  Signing in...
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4 mr-2" />
                  Sign in Securely
                </>
              )}
            </Button>

            <p className="text-xs text-muted-foreground text-center">
              New users are automatically registered on first sign-in.
            </p>
          </div>

          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()}. Built with love using{" "}
            <a
              href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              caffeine.ai
            </a>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
