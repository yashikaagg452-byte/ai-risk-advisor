# AI Risk Advisor

## Current State
New project -- no existing code.

## Requested Changes (Diff)

### Add
- Conversational AI risk advisor powered by OpenAI GPT-4o via HTTP outcalls
- User authentication (sign up / log in) with session management
- Stripe payment integration for premium tier upgrade
- Free tier: stock market risk analysis via chat
- Premium tier: unlocks crypto, real estate, bonds, commodities analysis
- Chat history saved per user across sessions
- Risk scenario breakdown (bull/bear/base case) in AI responses
- Disclaimer banner: "This is a suggestion only, not financial advice"
- Professional dashboard with chat interface, risk indicators, scenario cards

### Modify
N/A (new project)

### Remove
N/A (new project)

## Implementation Plan

### Backend (Motoko)
- User profiles: store userId, tier (free/premium), createdAt
- Chat sessions: store messages per user (userId, role, content, timestamp)
- saveChatMessage(userId, role, content) -> MessageId
- getChatHistory(userId) -> [Message]
- getUserProfile(userId) -> UserProfile
- setUserPremium(userId) -> () -- called after Stripe payment confirmed
- clearChatHistory(userId) -> ()
- HTTP outcall to OpenAI GPT-4o with system prompt tuned for risk advisor persona
- Stripe webhook handler to upgrade user tier on successful payment

### Frontend (React)
- Auth screens: login / register
- Main dashboard: left sidebar (history/nav), main chat area, right panel (risk summary)
- Chat input with send button
- AI messages rendered with formatted scenario cards (bull/bear/base)
- Premium gate: locked overlay on non-stock asset classes with upgrade CTA
- Stripe checkout redirect for premium upgrade
- Disclaimer shown persistently in UI
- Asset class selector (Stock free, Crypto/Real Estate/Bonds/Commodities locked for free)
- Responsive, professional design -- approachable for new investors
