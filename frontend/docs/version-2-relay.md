# BSS Signature v2 — Server-Side Relay Development Guide

> **Goal:** Implement server-side email signature injection using an SMTP relay, eliminating client-side limitations.

---

## 🎯 Why Version 2?

### Problems with v1 (Client-Side Add-in)

| Issue | Impact |
|-------|--------|
| User can remove signature | Compliance/branding not enforceable |
| Classic Outlook not supported | Large user base excluded |
| iOS/Android Outlook apps unsupported | Mobile users have no signatures |
| Requires user consent flow | Friction for new users |

### v2 Solution: Hybrid Approach

**Server-Side Relay (Enforcement)**
- Signature injected **after** user sends email, **before** it leaves the organization
- User cannot modify or remove it
- Works on **ALL** email clients (Classic Outlook, mobile, web, third-party)
- Zero client-side dependencies

**Client-Side Add-in (Preview) — Retained from v1**
- Keeps working on Outlook Web and New Outlook Desktop
- Shows signature preview while composing
- User sees what signature will be added
- Improves UX — no surprise signature after sending

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         ORGANIZATION TENANT                              │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   ┌──────────┐    ┌─────────────────┐    ┌──────────────────────────┐  │
│   │  User    │───▶│  Exchange Online │───▶│  Outbound Connector      │  │
│   │ (Outlook)│    │  (Microsoft 365) │    │  (Smart Host: Relay IP)  │  │
│   └──────────┘    └─────────────────┘    └───────────┬──────────────┘  │
│                          ▲                           │                  │
│                          │                           │                  │
│                          │ Return with signature     │                  │
│                          │ (via Inbound Connector)   │                  │
│                          │                           │                  │
└──────────────────────────┼───────────────────────────┼──────────────────┘
                           │                           │
                           │                           ▼
┌──────────────────────────┴────────────────────────────────────────────────┐
│                        KAMATERA SERVER (Port 25 Open)                     │
├───────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│   ┌─────────────────────────────────────────────────────────────────┐    │
│   │                     SMTP RELAY SERVICE                           │    │
│   │                                                                  │    │
│   │  ┌─────────────┐    ┌─────────────────┐    ┌─────────────────┐  │    │
│   │  │ Receive     │───▶│ Fetch Signature │───▶│ Inject          │  │    │
│   │  │ (Port 25)   │    │ (HTTP to Next)  │    │ Signature       │  │    │
│   │  └─────────────┘    └─────────────────┘    └────────┬────────┘  │    │
│   │                                                      │           │    │
│   │                     ┌────────────────────────────────┘           │    │
│   │                     ▼                                            │    │
│   │              ┌──────────────────────────┐                        │    │
│   │              │ Return to Microsoft 365  │────────────────────────┼────┘
│   │              │ (Exchange Online)        │                        │
│   │              └──────────────────────────┘                        │
│   └─────────────────────────────────────────────────────────────────┘    │
│                              │                                            │
│                              │ HTTP Request                               │
│                              ▼                                            │
│   ┌─────────────────────────────────────────────────────────────────┐    │
│   │                  NEXT.JS APP (Existing)                          │    │
│   │  ┌─────────────────────────────────────────────────────────────┐│    │
│   │  │ GET /api/relay/signature?email=user@company.com             ││    │
│   │  │ Returns: HTML signature template                            ││    │
│   │  └─────────────────────────────────────────────────────────────┘│    │
│   └─────────────────────────────────────────────────────────────────┘    │
│                                                                           │
└───────────────────────────────────────────────────────────────────────────┘

                    Microsoft 365 handles final delivery
                                    │
                                    ▼
                         ┌─────────────────────┐
                         │   RECIPIENT INBOX   │
                         │   (With Signature)  │
                         └─────────────────────┘
```

### Flow Summary

1. **User sends email** → Exchange Online receives it
2. **Outbound Connector** → Routes to relay server (smart host)
3. **Relay server** → Fetches signature from Next.js API
4. **Relay server** → Injects signature into email body
5. **Relay server** → Sends back to Microsoft 365 (Exchange Online)
6. **Microsoft 365** → Handles final delivery (MX lookup, DKIM signing, etc.)

---

## 📦 Phase Breakdown

---

## 🔷 Phase 1 — Infrastructure Setup

**Goal:** Prepare Kamatera server and basic SMTP relay

### 1.1 Kamatera Server Setup

- [ ] Provision Ubuntu 22.04 LTS server
- [ ] Ensure port 25 is open (inbound + outbound)
- [ ] Configure firewall (UFW):
  ```bash
  ufw allow 25/tcp    # SMTP
  ufw allow 587/tcp   # Submission (optional)
  ufw allow 443/tcp   # HTTPS for API
  ufw allow 22/tcp    # SSH
  ```
- [ ] Set up reverse DNS (PTR record) — **critical for email deliverability**
- [ ] Configure hostname to match PTR record

### 1.2 DNS Configuration (Client's Domain)

Add these records to the client's DNS:

| Type | Name | Value | Purpose |
|------|------|-------|---------|
| A | `relay.sigtest.website` | `<Kamatera IP>` | Relay server hostname |
| A | `app.sigtest.website` | `<Kamatera IP>` | Next.js app (if hosted on same server) |
| MX | `sigtest.website` | Points to M365 | Inbound mail via Microsoft 365 |
| TXT | `@` | SPF record (see below) | SPF authorization |
| TXT | `_dmarc` | (review policy) | DMARC alignment |

**SPF Update Example:**
```
v=spf1 include:spf.protection.outlook.com ip4:<RELAY_IP> -all
```

### 1.3 SSL/TLS Certificates

- [ ] Install Certbot
- [ ] Generate certificate for `relay.sigtest.website`
- [ ] Configure auto-renewal

### ✅ Phase 1 Deliverable

Server ready with open port 25, DNS configured, SSL ready

---

## 🔷 Phase 2 — SMTP Relay Application

**Goal:** Build Node.js SMTP relay service

### 2.1 Technology Choice

| Option | Pros | Cons |
|--------|------|------|
| **Haraka** | Plugin-based, Node.js native, production-ready | Learning curve |
| **smtp-server (npm)** | Simple, lightweight | Manual queue management |
| **Postal** | Full MTA, web UI | Overkill for single-tenant |

**Recommendation:** Start with `smtp-server` + `nodemailer` for simplicity, migrate to Haraka if needed.

### 2.2 Relay Service Structure

```
relay-server/
├── src/
│   ├── index.ts              # Entry point
│   ├── smtp/
│   │   ├── server.ts         # SMTP server setup
│   │   ├── handlers.ts       # Connection/message handlers
│   │   └── auth.ts           # IP whitelist / auth
│   ├── processing/
│   │   ├── parser.ts         # Parse email (mailparser)
│   │   ├── signature.ts      # Fetch & inject signature
│   │   └── rebuilder.ts      # Rebuild email with signature
│   ├── delivery/
│   │   └── sender.ts         # Send back to Microsoft 365
│   ├── api/
│   │   └── health.ts         # Health check endpoint
│   └── utils/
│       ├── logger.ts         # Logging (pino)
│       └── config.ts         # Environment config
├── package.json
├── tsconfig.json
├── Dockerfile
└── docker-compose.yml
```

### 2.3 Core Dependencies

```json
{
  "dependencies": {
    "smtp-server": "^3.13.0",
    "nodemailer": "^6.9.0",
    "mailparser": "^3.6.0",
    "mailcomposer": "^4.0.1",
    "dns": "native",
    "pino": "^8.0.0",
    "dotenv": "^16.0.0"
  }
}
```

### 2.4 SMTP Server Implementation

```ts
// Pseudocode - actual implementation in Phase 2
import { SMTPServer } from 'smtp-server';

const server = new SMTPServer({
  secure: false,           // STARTTLS supported
  authOptional: true,      // Rely on IP whitelist
  onConnect(session, callback) {
    // Verify source IP is Exchange Online
    if (!isAllowedIP(session.remoteAddress)) {
      return callback(new Error('Not authorized'));
    }
    callback();
  },
  onData(stream, session, callback) {
    // 1. Parse incoming email
    // 2. Extract sender email
    // 3. Fetch signature from Next.js API
    // 4. Inject signature into HTML body
    // 5. Send back to Microsoft 365 (Exchange Online MX)
    callback();
  }
});

server.listen(25);
```

### 2.5 Signature Injection Logic

```ts
async function injectSignature(email: ParsedMail): Promise<string> {
  const senderEmail = email.from?.value[0]?.address;
  
  // Fetch signature from existing Next.js endpoint
  const response = await fetch(
    `${NEXTJS_API_URL}/api/relay/signature?email=${senderEmail}`,
    { headers: { 'X-Relay-Secret': RELAY_API_SECRET } }
  );
  
  const { html: signatureHtml } = await response.json();
  
  if (!signatureHtml) return email.html; // No signature configured
  
  // Inject before </body> or at end
  if (email.html) {
    return email.html.replace(
      /<\/body>/i,
      `<div class="bss-signature">${signatureHtml}</div></body>`
    );
  }
  
  // Plain text fallback
  return email.text + '\n\n' + htmlToText(signatureHtml);
}
```

### 2.6 Security Measures

- [ ] IP whitelist (Exchange Online IPs only)
- [ ] Rate limiting per sender
- [ ] API secret for Next.js communication
- [ ] TLS for all connections
- [ ] Logging all transactions

### ✅ Phase 2 Deliverable

Working SMTP relay that:
1. Receives email on port 25 from Exchange Online
2. Fetches signature from Next.js API
3. Injects signature into email body
4. Returns email to Microsoft 365 for final delivery

---

## 🔷 Phase 3 — Next.js API Updates

**Goal:** Add relay-specific endpoint and tracking

### 3.1 New API Endpoint

Create `/api/relay/signature` — similar to existing `/api/signature` but:
- Authenticated via `X-Relay-Secret` header (not Azure token)
- Returns raw HTML (no wrapper)
- Logs relay requests separately

```ts
// app/api/relay/signature/route.ts
export async function GET(request: Request) {
  // Verify relay secret
  const secret = request.headers.get('X-Relay-Secret');
  if (secret !== process.env.RELAY_API_SECRET) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  
  const { searchParams } = new URL(request.url);
  const email = searchParams.get('email');
  
  // Use existing signature resolution logic
  const signature = await resolveSignature(email);
  
  // Log for analytics
  await logRelayRequest(email);
  
  return Response.json({ html: signature });
}
```

### 3.2 Database Updates

Add relay tracking table:

```prisma
model RelayLog {
  id          String   @id @default(cuid())
  senderEmail String
  recipientCount Int
  signatureId String?
  processedAt DateTime @default(now())
  status      String   // success, no_signature, error
  errorMessage String?
}
```

### 3.3 Dashboard Updates

- [ ] Add "Relay Statistics" section
- [ ] Show emails processed via relay
- [ ] Show signature injection rate
- [ ] Error monitoring

### 3.4 Environment Variables

Add to `.env`:

```env
# Relay Server Communication
RELAY_API_SECRET=<random-32-char-string>
RELAY_SERVER_IP=<kamatera-ip>
```

### ✅ Phase 3 Deliverable

Next.js app ready to serve signatures to relay server

---

## 🔷 Phase 4 — Microsoft 365 Configuration

**Goal:** Configure Exchange Online to route mail through relay and accept it back

### 4.1 Exchange Admin Center Setup

> ⚠️ **Two connectors required: Outbound (to relay) + Inbound (from relay)**

#### Step 1: Create Outbound Connector (Office 365 → Relay)

1. Go to **Exchange Admin Center** → **Mail flow** → **Connectors**
2. Click **+ Add a connector**
3. Configure:
   - **Connection from:** Office 365
   - **Connection to:** Partner organization
   - **Name:** `BSS Signature Relay - Outbound`
   - **Description:** Routes outbound mail to signature relay for processing

| Setting | Value |
|---------|-------|
| When to use | Only when email is sent to these domains: `*` (all external) |
| Routing | Route through smart host |
| Smart host | `relay.sigtest.website` or `<RELAY_IP>` |
| TLS | Always use TLS |
| Certificate validation | (optional, recommended for production) |

#### Step 2: Create Inbound Connector (Relay → Office 365)

1. Go to **Exchange Admin Center** → **Mail flow** → **Connectors**
2. Click **+ Add a connector**
3. Configure:
   - **Connection from:** Partner organization
   - **Connection to:** Office 365
   - **Name:** `BSS Signature Relay - Inbound`
   - **Description:** Accepts processed mail back from relay server

| Setting | Value |
|---------|-------|
| How to identify partner | By sender IP address |
| IP address | `<RELAY_SERVER_IP>` |
| TLS | Require TLS |
| Reject if not from this IP | Yes |

> ⚠️ The inbound connector ensures Exchange accepts mail back from your relay and doesn't treat it as external spam.

#### Step 3: Validate Connectors

- Send test email to external address
- Verify it passes through relay (check relay logs)
- Verify signature is injected
- Verify email is delivered to recipient (Microsoft handles final delivery)

### 4.2 Transport Rules (Optional Refinements)

Create rules to control which emails go through relay:

**Example: Skip relay for internal emails**

1. Go to **Mail flow** → **Rules**
2. Create rule:
   - **Name:** `Skip Relay for Internal`
   - **Condition:** Sender is internal, Recipient is internal
   - **Action:** Bypass the connector (route directly)

**Example: Skip relay for specific senders**

- Condition: Sender is member of `NoSignature` group
- Action: Bypass connector

### 4.3 SPF/DKIM/DMARC Updates

#### SPF Record

Update to include relay server:

```
v=spf1 include:spf.protection.outlook.com ip4:<RELAY_IP> -all
```

#### DKIM

Two options:

1. **Preserve original DKIM** (recommended)
   - Relay must not modify headers that break DKIM
   - Only modify body (signature injection may break body hash)
   
2. **Re-sign with relay DKIM**
   - Generate DKIM keys for relay server
   - Add DNS record
   - Configure relay to sign outbound

> ⚠️ DKIM body hash (`bh=`) will change when signature is injected. You may need to re-sign or accept DKIM failure for body.

#### DMARC

Review policy — if strict (`p=reject`), ensure:
- SPF passes (relay IP in SPF)
- DKIM alignment (either preserve or re-sign)

### 4.4 Azure App Registration Updates

**No changes required** for relay functionality.

The relay server communicates with Next.js via API secret, not Azure tokens.

However, if you want relay server to validate sender against Azure AD:

- Add `Mail.Send` application permission (optional)
- Use client credentials flow

### ✅ Phase 4 Deliverable

- Outbound connector routing mail through relay
- SPF updated
- Test emails showing signatures

---

## 🔷 Phase 5 — Testing & Validation

**Goal:** Comprehensive testing before production

### 5.1 Test Matrix

| Scenario | Client | Expected Result |
|----------|--------|-----------------|
| New email to external | Outlook Desktop | Signature injected |
| New email to external | Outlook Web | Signature injected |
| New email to external | Outlook Mobile (iOS) | Signature injected |
| New email to external | Outlook Mobile (Android) | Signature injected |
| New email to external | Classic Outlook | Signature injected |
| New email to external | Third-party client | Signature injected |
| Reply to external | Any | Signature injected |
| Forward to external | Any | Signature injected |
| Internal email | Any | No signature (if rule configured) |
| User with override | Any | Override signature used |
| User with no rules | Any | No signature / default |

### 5.2 Email Deliverability Testing

- [ ] Test with mail-tester.com
- [ ] Verify SPF pass
- [ ] Check DKIM status
- [ ] Verify DMARC alignment
- [ ] Test spam score

### 5.3 Load Testing

- [ ] Simulate concurrent email volume
- [ ] Monitor relay server resources
- [ ] Test queue handling under load

### 5.4 Failure Scenarios

| Scenario | Expected Behavior |
|----------|-------------------|
| Relay server down | Email queued in Exchange, retry |
| Next.js API down | Email sent without signature (configurable) |
| Invalid sender email | Email sent without signature |
| Malformed email | Log error, forward as-is |

### ✅ Phase 5 Deliverable

Documented test results, all scenarios passing

---

## 🔷 Phase 6 — Production Deployment

**Goal:** Go live with monitoring

### 6.1 Deployment Checklist

- [ ] Relay server hardened (fail2ban, updates)
- [ ] Monitoring configured (uptime, resources)
- [ ] Alerting set up (email/Slack on failures)
- [ ] Backup strategy for relay logs
- [ ] Rollback plan documented

### 6.2 Monitoring Stack

```
relay-server/
├── monitoring/
│   ├── prometheus/
│   │   └── prometheus.yml
│   ├── grafana/
│   │   └── dashboards/
│   └── docker-compose.monitoring.yml
```

Key metrics:
- Emails processed per minute
- Signature injection success rate
- API response time
- Queue depth
- Error rate

### 6.3 Gradual Rollout

1. **Week 1:** Route 10% of users (test group)
2. **Week 2:** Route 50% of users
3. **Week 3:** Route 100% of users

Use Exchange transport rules to control rollout percentage.

### ✅ Phase 6 Deliverable

Production system live with monitoring

---

## 🔷 Phase 7 — Add-in Update for Preview Mode

**Goal:** Update add-in to work as preview-only alongside relay enforcement

### Hybrid Strategy (Confirmed)

| Client | Add-in Support | Signature Source |
|--------|----------------|------------------|
| Outlook Web | ✅ Yes | Preview via add-in, enforced via relay |
| New Outlook Desktop | ✅ Yes | Preview via add-in, enforced via relay |
| Classic Outlook Desktop | ❌ No | Relay only (no preview) |
| Outlook iOS | ❌ No | Relay only (no preview) |
| Outlook Android | ❌ No | Relay only (no preview) |
| Third-party clients | ❌ No | Relay only (no preview) |

### Add-in Modifications

1. **Update messaging** — Show "Preview: This signature will be added when you send"
2. **Make signature read-only** — User can view but not edit in compose
3. **Add visual indicator** — Badge showing "Auto-applied on send"
4. **Remove manual insert button** — No longer needed since relay handles it

### Benefits of Hybrid Approach

- Users on supported clients see signature while composing
- No surprise — they know what will be added
- Relay ensures enforcement regardless of client
- Smooth transition from v1 — existing add-in users keep familiar UX

---

## 📋 Environment Variables Summary

### Next.js App (`.env`)

```env
# Existing variables...
AZURE_AD_CLIENT_ID=...
AZURE_AD_TENANT_ID=...
# ... etc

# NEW: Relay Server Communication
RELAY_API_SECRET=<generate: openssl rand -base64 32>
RELAY_ENABLED=true
```

### Relay Server (`.env`)

```env
# Server Config
SMTP_PORT=25
SMTP_HOST=0.0.0.0
TLS_KEY_PATH=/etc/letsencrypt/live/relay.sigtest.website/privkey.pem
TLS_CERT_PATH=/etc/letsencrypt/live/relay.sigtest.website/fullchain.pem

# Next.js API
NEXTJS_API_URL=https://app.sigtest.website
RELAY_API_SECRET=<same as Next.js>

# Security
ALLOWED_IPS=40.92.0.0/15,40.107.0.0/16,52.100.0.0/14,104.47.0.0/17
# Above are Exchange Online IP ranges - verify current ranges

# Delivery
FALLBACK_BEHAVIOR=send_without_signature  # or 'queue' or 'reject'

# Logging
LOG_LEVEL=info
LOG_PATH=/var/log/relay/
```

---

## 📋 Azure/M365 Configuration Checklist

### No Azure App Changes Required

The relay server uses API secret authentication, not Azure AD.

### Exchange Admin Center

- [ ] Create outbound connector to relay smart host
- [ ] Configure connector for all external domains (`*`)
- [ ] Enable TLS for connector
- [ ] (Optional) Create transport rules for exceptions

### DNS

- [ ] Add A record for relay hostname
- [ ] Update SPF to include relay IP
- [ ] Configure PTR record (reverse DNS) on Kamatera
- [ ] (Optional) Add DKIM record for relay signing

---

## 🚨 Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Relay server becomes single point of failure | Exchange queues mail on relay failure; consider redundancy |
| Email deliverability issues | Proper SPF/DKIM/DMARC; test thoroughly |
| Performance bottleneck | Monitor and scale; consider async processing |
| Security breach | IP whitelist, TLS, API secrets, regular audits |
| DKIM breakage | Accept body hash change or implement re-signing |

---

## 📅 Estimated Timeline

| Phase | Duration | Dependencies |
|-------|----------|--------------|
| Phase 1: Infrastructure | 2-3 days | Kamatera access, DNS access |
| Phase 2: Relay Service | 5-7 days | Phase 1 complete |
| Phase 3: Next.js Updates | 2-3 days | Can parallel with Phase 2 |
| Phase 4: M365 Config | 1-2 days | Phase 2 complete |
| Phase 5: Testing | 3-5 days | All phases complete |
| Phase 6: Production | 1-2 days | Testing passed |

**Total: ~2-3 weeks**

---

## 🌐 Test Domain

**Domain:** `sigtest.website` (GoDaddy)

| Subdomain | Purpose |
|-----------|--------|
| `relay.sigtest.website` | SMTP relay server (Kamatera) |
| `app.sigtest.website` | Next.js signature management app |
| `@sigtest.website` | Test mailboxes (Microsoft 365) |

---

## 📚 References

- [Exchange Online Outbound Connectors](https://learn.microsoft.com/en-us/exchange/mail-flow-best-practices/use-connectors-to-configure-mail-flow/set-up-connectors-to-route-mail)
- [Exchange Online IP Ranges](https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges)
- [smtp-server npm](https://nodemailer.com/extras/smtp-server/)
- [Haraka SMTP Server](https://haraka.github.io/)
- [SPF Record Syntax](https://www.spfwizard.net/)
- [DKIM Setup Guide](https://www.mailhardener.com/kb/dkim)

---

## 🔄 Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | Initial | v2 development plan created |

