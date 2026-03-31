import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { Identity } from "@icp-sdk/core/agent";
import {
  BarChart2,
  Bell,
  ChevronRight,
  Eye,
  History,
  Key,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Minus,
  Send,
  Settings,
  Shield,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { ChatMessage, UserProfile, backendInterface } from "../backend.d";
import { useInternetIdentity } from "../hooks/useInternetIdentity";

const OPENAI_SYSTEM_PROMPT = `You are Aria, a professional investment risk advisor at AssetGuard AI. You are warm, conversational, and precise. When analyzing investments, always structure your response to include: 1) A brief conversational assessment, 2) Bull Case scenario (optimistic), 3) Base Case scenario (realistic), 4) Bear Case scenario (pessimistic), 5) Key risk factors to watch. Keep language accessible to new investors. Always end with: '⚠️ Disclaimer: This analysis is for informational purposes only and should not be considered financial advice. Please consult a licensed financial advisor before making investment decisions.'`;

const ASSET_CLASSES = [
  { id: "stocks", label: "Stocks", free: true, badge: "FREE" },
  { id: "crypto", label: "Crypto", free: false, badge: "PREMIUM" },
  { id: "real-estate", label: "Real Estate", free: false, badge: "PREMIUM" },
  { id: "bonds", label: "Bonds", free: false, badge: "PREMIUM" },
  { id: "commodities", label: "Commodities", free: false, badge: "PREMIUM" },
];

const MOCK_SCENARIOS = {
  bull: {
    growth: "+24%",
    downside: "-8%",
    label: "Bull Case",
    risk: "Low Risk",
  },
  base: {
    growth: "+12%",
    downside: "-15%",
    label: "Base Case",
    risk: "Moderate Risk",
    vix: "18",
  },
  bear: {
    growth: "-22%",
    downside: "-45%",
    label: "Bear Case",
    risk: "High Risk",
    recession: "35%",
  },
};

interface ScenarioData {
  bull: { growth: string; downside: string; label: string; risk: string };
  base: {
    growth: string;
    downside: string;
    label: string;
    risk: string;
    vix?: string;
  };
  bear: {
    growth: string;
    downside: string;
    label: string;
    risk: string;
    recession?: string;
  };
}

interface Props {
  identity: Identity;
  userProfile: UserProfile | null;
  actor: backendInterface | null;
}

export default function Dashboard({ identity, userProfile, actor }: Props) {
  const { clear } = useInternetIdentity();
  const userId = identity.getPrincipal().toString();
  const isPremium = userProfile?.isPremium ?? false;
  const shortId = `${userId.slice(0, 8)}...`;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState("stocks");
  const [scenarios, setScenarios] = useState<ScenarioData>(MOCK_SCENARIOS);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("openai_api_key") ?? "",
  );
  const [tempApiKey, setTempApiKey] = useState("");
  const [activeNav, setActiveNav] = useState("dashboard");
  const [upgrading, setUpgrading] = useState(false);

  const chatBottomRef = useRef<HTMLDivElement>(null);
  const messagesLen = messages.length;

  useEffect(() => {
    if (!actor) return;
    actor.getChatHistory(userId).then(setMessages).catch(console.error);
  }, [userId, actor]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to bottom when messages update
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messagesLen, isTyping]);

  const handleSend = async () => {
    if (!actor) return;
    const content = input.trim();
    if (!content || isTyping) return;
    setInput("");

    const userMsg: ChatMessage = {
      id: BigInt(Date.now()),
      userId,
      role: "user",
      content,
      timestamp: BigInt(Date.now()),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    try {
      await actor.saveChatMessage(userId, "user", content);

      const history = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const openaiMessages = [
        {
          role: "system",
          content: `${OPENAI_SYSTEM_PROMPT} The user is analyzing: ${selectedAsset}.`,
        },
        ...history,
      ];

      const key = apiKey || "YOUR_OPENAI_API_KEY";
      const raw = await actor.askOpenAI(key, JSON.stringify(openaiMessages));

      // Parse AI response
      let aiText = raw;
      try {
        const parsed = JSON.parse(raw);
        if (parsed.choices?.[0]?.message?.content) {
          aiText = parsed.choices[0].message.content;
        } else if (typeof parsed === "string") {
          aiText = parsed;
        }
      } catch {
        // raw is already text
      }

      await actor.saveChatMessage(userId, "assistant", aiText);
      const aiMsg: ChatMessage = {
        id: BigInt(Date.now() + 1),
        userId,
        role: "assistant",
        content: aiText,
        timestamp: BigInt(Date.now()),
      };
      setMessages((prev) => [...prev, aiMsg]);

      // Try to extract scenario data
      parseScenarios(aiText);
    } catch (err) {
      toast.error("Failed to get AI response. Check your API key in settings.");
      console.error(err);
    } finally {
      setIsTyping(false);
    }
  };

  const parseScenarios = (text: string) => {
    const bullMatch = text.match(/bull[^\n]*([+-]?\d+(?:\.\d+)?%)/i);
    const bearMatch = text.match(/bear[^\n]*(-\d+(?:\.\d+)?%)/i);
    if (bullMatch || bearMatch) {
      setScenarios((prev) => ({
        ...prev,
        ...(bullMatch ? { bull: { ...prev.bull, growth: bullMatch[1] } } : {}),
        ...(bearMatch ? { bear: { ...prev.bear, growth: bearMatch[1] } } : {}),
      }));
    }
  };

  const handleAssetSelect = (assetId: string) => {
    const asset = ASSET_CLASSES.find((a) => a.id === assetId);
    if (!asset) return;
    if (!asset.free && !isPremium) {
      setShowUpgradeModal(true);
      return;
    }
    setSelectedAsset(assetId);
  };

  const handleUpgrade = async () => {
    if (!actor) return;
    setUpgrading(true);
    try {
      const url = await actor.createCheckoutSession(
        [
          {
            productName: "AssetGuard AI Premium",
            currency: "usd",
            quantity: 1n,
            priceInCents: 1999n,
            productDescription:
              "Unlock all asset classes: Crypto, Real Estate, Bonds, Commodities",
          },
        ],
        `${window.location.origin}?payment=success`,
        `${window.location.origin}?payment=cancel`,
      );
      window.location.href = url;
    } catch {
      toast.error("Failed to create checkout session.");
    } finally {
      setUpgrading(false);
    }
  };

  const saveApiKey = () => {
    localStorage.setItem("openai_api_key", tempApiKey);
    setApiKey(tempApiKey);
    setShowSettingsModal(false);
    toast.success("API key saved!");
  };

  const navItems = [
    { id: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { id: "analysis", icon: BarChart2, label: "Market Analysis" },
    { id: "monitor", icon: Eye, label: "Risk Monitor" },
    { id: "history", icon: History, label: "Chat History" },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Disclaimer Banner */}
      <div className="bg-warning/10 border-b border-warning/20 px-4 py-2 text-center">
        <p className="text-xs text-warning font-medium">
          ⚠️ RISK WARNING: All analysis provided is for informational purposes
          only and is not financial advice.
        </p>
      </div>

      {/* Header */}
      <header className="h-14 bg-sidebar border-b border-border flex items-center px-4 gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-2.5 w-56">
          <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
            <Shield className="w-4 h-4 text-primary" />
          </div>
          <span className="font-bold text-foreground">AssetGuard AI</span>
        </div>

        <nav className="hidden md:flex items-center gap-1 flex-1">
          {["Dashboard", "Risk Reports", "Portfolio", "Settings"].map(
            (item) => (
              <button
                type="button"
                key={item}
                data-ocid={`nav.${item.toLowerCase().replace(" ", "_")}.link`}
                className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  item === "Dashboard"
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent"
                }`}
              >
                {item}
              </button>
            ),
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button
            data-ocid="header.settings.button"
            variant="ghost"
            size="icon"
            className="w-8 h-8 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setTempApiKey(apiKey);
              setShowSettingsModal(true);
            }}
          >
            <Key className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="w-8 h-8 text-muted-foreground hover:text-foreground"
          >
            <Bell className="w-4 h-4" />
          </Button>
          <Avatar className="w-8 h-8">
            <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
              {userId.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="hidden sm:block text-sm text-muted-foreground">
            {shortId}
          </span>
          {isPremium && (
            <Badge className="bg-primary text-primary-foreground text-xs px-2 font-bold gold-glow">
              PREMIUM
            </Badge>
          )}
          <Button
            data-ocid="header.logout.button"
            variant="ghost"
            size="icon"
            className="w-8 h-8 text-muted-foreground hover:text-foreground"
            onClick={clear}
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="hidden lg:flex w-56 flex-col bg-sidebar border-r border-border flex-shrink-0">
          <ScrollArea className="flex-1 px-3 py-4">
            <nav className="space-y-1">
              {navItems.map(({ id, icon: Icon, label }) => (
                <button
                  type="button"
                  key={id}
                  data-ocid={`sidebar.${id}.link`}
                  onClick={() => setActiveNav(id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeNav === id
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </nav>

            <Separator className="my-4 bg-border" />

            <p className="text-xs text-muted-foreground px-3 mb-2 font-medium uppercase tracking-wider">
              Recent Chats
            </p>
            <div className="space-y-1">
              {messages
                .filter((m) => m.role === "user")
                .slice(-5)
                .reverse()
                .map((m, i) => (
                  <button
                    type="button"
                    key={m.id.toString()}
                    data-ocid={`sidebar.chat.item.${i + 1}`}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors text-left"
                  >
                    <MessageSquare className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">{m.content}</span>
                  </button>
                ))}
            </div>
          </ScrollArea>

          {/* Upgrade button */}
          {!isPremium && (
            <div className="p-3 border-t border-border">
              <button
                type="button"
                data-ocid="sidebar.upgrade.button"
                onClick={() => setShowUpgradeModal(true)}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg bg-primary/10 border border-primary/30 hover:bg-primary/20 transition-colors"
              >
                <Star className="w-4 h-4 text-primary" />
                <div className="flex-1 text-left">
                  <p className="text-xs font-semibold text-primary">
                    Upgrade to Premium
                  </p>
                  <p className="text-xs text-muted-foreground">$19.99/mo</p>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-primary" />
              </button>
            </div>
          )}
        </aside>

        {/* Main content */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Asset class selector */}
          <div className="px-4 pt-4 pb-2 flex-shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {ASSET_CLASSES.map((asset) => {
                const isLocked = !asset.free && !isPremium;
                const isSelected = selectedAsset === asset.id;
                return (
                  <button
                    type="button"
                    key={asset.id}
                    data-ocid={`asset.${asset.id}.tab`}
                    onClick={() => handleAssetSelect(asset.id)}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all border ${
                      isSelected
                        ? "bg-success/10 border-success/40 text-success green-glow"
                        : isLocked
                          ? "border-border text-muted-foreground hover:border-primary/40 hover:text-primary/80"
                          : "border-border text-muted-foreground hover:text-foreground hover:border-border"
                    }`}
                  >
                    {isLocked ? <Lock className="w-3 h-3" /> : null}
                    {asset.label}
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        asset.free
                          ? "bg-success/15 text-success"
                          : "bg-primary/15 text-primary"
                      }`}
                    >
                      {asset.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat area */}
          <div className="flex-1 flex flex-col overflow-hidden px-4 pb-4">
            <div className="flex-1 bg-card border border-border rounded-xl flex flex-col overflow-hidden shadow-card">
              {/* Chat messages */}
              <ScrollArea className="flex-1 p-4">
                <div className="space-y-4">
                  {messages.length === 0 && (
                    <div
                      data-ocid="chat.empty_state"
                      className="flex flex-col items-center justify-center py-16 text-center"
                    >
                      <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
                        <Shield className="w-8 h-8 text-primary" />
                      </div>
                      <h3 className="text-lg font-semibold text-foreground mb-2">
                        Hi, I'm Aria 👋
                      </h3>
                      <p className="text-muted-foreground text-sm max-w-md">
                        I'm your AI investment risk advisor. Ask me about any
                        stock, your portfolio, or investment strategy — I'll
                        break it down with real scenario analysis.
                      </p>
                      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-sm">
                        {[
                          "What's the risk on Tesla stock?",
                          "Analyze Apple for long-term investing",
                          "Is now a good time to buy S&P 500?",
                          "How risky is investing $10k in NVIDIA?",
                        ].map((suggestion) => (
                          <button
                            type="button"
                            key={suggestion}
                            onClick={() => setInput(suggestion)}
                            className="text-left text-xs px-3 py-2 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-accent/50 transition-colors"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((msg, i) => (
                    <motion.div
                      key={msg.id.toString()}
                      data-ocid={`chat.message.item.${i + 1}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 ${
                        msg.role === "user" ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      <Avatar className="w-8 h-8 flex-shrink-0">
                        <AvatarFallback
                          className={`text-xs font-bold ${
                            msg.role === "user"
                              ? "bg-secondary text-foreground"
                              : "bg-primary/10 text-primary"
                          }`}
                        >
                          {msg.role === "user"
                            ? userId.slice(0, 2).toUpperCase()
                            : "AI"}
                        </AvatarFallback>
                      </Avatar>
                      <div
                        className={`flex flex-col gap-1 max-w-[80%] ${
                          msg.role === "user" ? "items-end" : "items-start"
                        }`}
                      >
                        <span className="text-xs text-muted-foreground font-medium">
                          {msg.role === "user" ? "You" : "AssetGuard AI (Aria)"}
                        </span>
                        <div
                          className={`px-4 py-3 rounded-xl text-sm leading-relaxed ${
                            msg.role === "user"
                              ? "bg-secondary text-foreground rounded-tr-sm"
                              : "bg-accent/50 text-foreground rounded-tl-sm border border-border"
                          }`}
                        >
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      </div>
                    </motion.div>
                  ))}

                  {isTyping && (
                    <motion.div
                      data-ocid="chat.loading_state"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex gap-3"
                    >
                      <Avatar className="w-8 h-8 flex-shrink-0">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                          AI
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-muted-foreground font-medium">
                          AssetGuard AI (Aria)
                        </span>
                        <div className="px-4 py-3 rounded-xl bg-accent/50 border border-border rounded-tl-sm">
                          <div className="flex gap-1.5 items-center">
                            <div className="typing-dot w-2 h-2 rounded-full bg-muted-foreground" />
                            <div className="typing-dot w-2 h-2 rounded-full bg-muted-foreground" />
                            <div className="typing-dot w-2 h-2 rounded-full bg-muted-foreground" />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <div ref={chatBottomRef} />
                </div>
              </ScrollArea>

              {/* Input */}
              <div className="p-3 border-t border-border">
                <div className="flex gap-2 items-end">
                  <div className="flex-1 relative">
                    <Input
                      data-ocid="chat.input"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder={`Ask about ${
                        ASSET_CLASSES.find((a) => a.id === selectedAsset)
                          ?.label ?? "investments"
                      }...`}
                      className="bg-background border-border text-foreground placeholder:text-muted-foreground pr-4 h-10"
                      disabled={isTyping}
                    />
                  </div>
                  <Button
                    data-ocid="chat.submit_button"
                    onClick={handleSend}
                    disabled={!input.trim() || isTyping}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 flex-shrink-0"
                  >
                    {isTyping ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 px-1">
                  ⚠️ AI analysis is for informational purposes only — not
                  financial advice.
                </p>
              </div>
            </div>
          </div>
        </main>

        {/* Right rail */}
        <aside className="hidden xl:flex w-64 flex-col bg-sidebar border-l border-border flex-shrink-0 overflow-y-auto">
          <div className="p-4 space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Risk Summary
              </h3>
              <div className="space-y-2">
                {/* Bull Case */}
                <div
                  data-ocid="risk.bull.card"
                  className="p-3 rounded-lg border border-success/30 bg-success/5"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-success" />
                      <span className="text-xs font-semibold text-success">
                        {scenarios.bull.label}
                      </span>
                    </div>
                    <Badge className="bg-success/15 text-success text-[10px] px-1.5 border-0">
                      {scenarios.bull.risk}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Growth
                      </p>
                      <p className="text-sm font-bold text-success">
                        {scenarios.bull.growth}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Downside
                      </p>
                      <p className="text-sm font-bold text-foreground">
                        {scenarios.bull.downside}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Base Case */}
                <div
                  data-ocid="risk.base.card"
                  className="p-3 rounded-lg border border-warning/30 bg-warning/5"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <Minus className="w-3.5 h-3.5 text-warning" />
                      <span className="text-xs font-semibold text-warning">
                        {scenarios.base.label}
                      </span>
                    </div>
                    <Badge className="bg-warning/15 text-warning text-[10px] px-1.5 border-0">
                      {scenarios.base.risk}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Growth
                      </p>
                      <p className="text-sm font-bold text-warning">
                        {scenarios.base.growth}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Downside
                      </p>
                      <p className="text-sm font-bold text-foreground">
                        {scenarios.base.downside}
                      </p>
                    </div>
                  </div>
                  {scenarios.base.vix && (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      VIX: {scenarios.base.vix}
                    </p>
                  )}
                </div>

                {/* Bear Case */}
                <div
                  data-ocid="risk.bear.card"
                  className="p-3 rounded-lg border border-danger/30 bg-danger/5"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5">
                      <TrendingDown className="w-3.5 h-3.5 text-danger" />
                      <span className="text-xs font-semibold text-danger">
                        {scenarios.bear.label}
                      </span>
                    </div>
                    <Badge className="bg-danger/15 text-danger text-[10px] px-1.5 border-0">
                      {scenarios.bear.risk}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Growth
                      </p>
                      <p className="text-sm font-bold text-danger">
                        {scenarios.bear.growth}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        Downside
                      </p>
                      <p className="text-sm font-bold text-foreground">
                        {scenarios.bear.downside}
                      </p>
                    </div>
                  </div>
                  {scenarios.bear.recession && (
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Recession prob: {scenarios.bear.recession}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <Separator className="bg-border" />

            {/* Key Metrics */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                Key Metrics
              </h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-accent/30 border border-border">
                  <span className="text-xs text-muted-foreground">
                    Market Volatility
                  </span>
                  <Badge className="bg-warning/15 text-warning text-[10px] px-1.5 border-0">
                    Elevated
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-accent/30 border border-border">
                  <span className="text-xs text-muted-foreground">
                    Crypto Risk
                  </span>
                  <Badge className="bg-danger/15 text-danger text-[10px] px-1.5 border-0">
                    Very High
                  </Badge>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-accent/30 border border-border">
                  <span className="text-xs text-muted-foreground">
                    Portfolio Score
                  </span>
                  <Badge className="bg-warning/15 text-warning text-[10px] px-1.5 border-0">
                    72 / 100
                  </Badge>
                </div>
              </div>
            </div>

            <Separator className="bg-border" />

            {/* Account status */}
            <div className="p-3 rounded-lg border border-border bg-accent/20">
              <div className="flex items-center gap-2 mb-2">
                <Shield className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  {isPremium ? "Premium Account" : "Free Account"}
                </span>
              </div>
              {!isPremium ? (
                <>
                  <p className="text-[10px] text-muted-foreground mb-2">
                    Upgrade to unlock Crypto, Real Estate, Bonds & more.
                  </p>
                  <button
                    type="button"
                    data-ocid="rail.upgrade.button"
                    onClick={() => setShowUpgradeModal(true)}
                    className="w-full text-xs font-semibold text-primary-foreground bg-primary hover:bg-primary/90 rounded-md py-1.5 transition-colors gold-glow"
                  >
                    Upgrade — $19.99/mo
                  </button>
                </>
              ) : (
                <p className="text-[10px] text-success">
                  All asset classes unlocked ✓
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="mt-auto p-4 border-t border-border">
            <p className="text-[10px] text-muted-foreground text-center">
              © {new Date().getFullYear()}. Built with ❤️ using{" "}
              <a
                href={`https://caffeine.ai?utm_source=caffeine-footer&utm_medium=referral&utm_content=${encodeURIComponent(window.location.hostname)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                caffeine.ai
              </a>
            </p>
          </div>
        </aside>
      </div>

      {/* Upgrade Modal */}
      <AnimatePresence>
        {showUpgradeModal && (
          <Dialog open onOpenChange={setShowUpgradeModal}>
            <DialogContent
              data-ocid="upgrade.modal"
              className="bg-card border-border max-w-md"
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-foreground">
                  <Star className="w-5 h-5 text-primary" />
                  Upgrade to Premium
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <p className="text-sm text-muted-foreground">
                  Unlock all asset classes and get comprehensive risk analysis
                  for:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    "Cryptocurrency",
                    "Real Estate",
                    "Bonds & Fixed Income",
                    "Commodities",
                  ].map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-primary/5 border border-primary/20"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-primary" />
                      <span className="text-xs text-foreground font-medium">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 flex items-center justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    Premium Plan
                  </span>
                  <span className="text-lg font-bold text-primary">
                    $19.99
                    <span className="text-xs text-muted-foreground">/mo</span>
                  </span>
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button
                  data-ocid="upgrade.cancel_button"
                  variant="outline"
                  onClick={() => setShowUpgradeModal(false)}
                  className="border-border text-muted-foreground hover:text-foreground"
                >
                  Maybe Later
                </Button>
                <Button
                  data-ocid="upgrade.confirm_button"
                  onClick={handleUpgrade}
                  disabled={upgrading}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 gold-glow"
                >
                  {upgrading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Star className="w-4 h-4 mr-2" />
                      Upgrade Now
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </AnimatePresence>

      {/* Settings / API Key Modal */}
      <AnimatePresence>
        {showSettingsModal && (
          <Dialog open onOpenChange={setShowSettingsModal}>
            <DialogContent
              data-ocid="settings.modal"
              className="bg-card border-border max-w-md"
            >
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-foreground">
                  <Settings className="w-5 h-5" />
                  API Key Settings
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label className="text-sm text-foreground">
                    OpenAI API Key
                  </Label>
                  <Input
                    data-ocid="settings.api_key.input"
                    type="password"
                    value={tempApiKey}
                    onChange={(e) => setTempApiKey(e.target.value)}
                    placeholder="sk-..."
                    className="bg-background border-border text-foreground"
                  />
                  <p className="text-xs text-muted-foreground">
                    Your API key is stored locally in your browser and never
                    sent to our servers. Get one at{" "}
                    <a
                      href="https://platform.openai.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      platform.openai.com
                    </a>
                  </p>
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button
                  data-ocid="settings.cancel_button"
                  variant="outline"
                  onClick={() => setShowSettingsModal(false)}
                  className="border-border text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4 mr-1" />
                  Cancel
                </Button>
                <Button
                  data-ocid="settings.save_button"
                  onClick={saveApiKey}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  Save Key
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}
