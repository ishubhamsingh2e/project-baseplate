---
name: emails
description: >-
  Designs, structures, and writes automated email flows, transactional alerts,
  and lifecycle communications. Enforces the "one email, one job" principle,
  high-clarity subject lines, scannable layouts, and unmistakable primary CTAs.
  Use when creating email templates, system notifications, or automated messages.
---

# emails — Enterprise Email Communications & Templates

`emails` governs the design, copywriting, and structure of automated system emails, transactional notifications, and lifecycle workflows across enterprise business modules (Invoicing, Procurement, Human Resources, and System Administration).

---

## The Three Core Principles

1. **One Email, One Job**: Every message must focus on a single primary objective and feature exactly one clear primary Call-to-Action (CTA). Secondary actions should be relegated to text links or omitted.
2. **Value & Clarity Before Friction**: Immediate summary upfront. If the email delivers an invoice, display the total amount, due date, and pay button in the top viewport before itemized tables.
3. **Scannable Layout**: Enterprise recipients scan emails on mobile and desktop in under 5 seconds. Use bold summary blocks, tabular data rows, and concise headers rather than dense prose paragraphs.

---

## Enterprise Email Categories

### 1. Transactional Documents (Invoices, Purchase Orders, Receipts)
- **Subject Line**: Explicit identifier and actionable status:
  - ✅ `[Invoice #INV-2026-042] $14,200.00 due on Nov 15, 2026 — Kumasoft`
  - ❌ `Your invoice is ready`
- **Key Information Hierarchy**:
  - Brand header with verified sender identity.
  - Prominent summary banner: Total Amount Due, Due Date, Reference Number.
  - Primary Action Button: `[Review & Pay Invoice]` or `[Download Official PDF]`.
  - Itemized recap table (tabular figures, line item descriptions, tax breakdown).
  - Regulatory footer: Digital signature status (PAdES PKI), registered company details.

### 2. Operational Approvals & Workflow Requests
- **Subject Line**: Action required + request details:
  - ✅ `Action Required: Expense Report #EXP-889 ($2,450.00) submitted by Jane Doe`
- **Body Hierarchy**:
  - Submitter name and department.
  - Request summary and business justification.
  - Clear dual buttons: Primary `[Approve Request]` (green/brand) and Secondary `[Review Details or Reject]` (outline).
  - Direct expiration deadline: *"Please act before Nov 05, 2026 to prevent payroll processing delays."*

### 3. System & Security Alerts (Air-Gap Appliance & Control Plane)
- **Subject Line**: Immediate urgency level:
  - ✅ `[Security Alert] New Administrator Session from 192.168.1.105`
  - ✅ `[License Notice] Kumasoft Appliance License expires in 14 days`
- **Body Hierarchy**:
  - Clear timestamp, device, and IP address.
  - Direct instruction on what to do if this was unexpected (*"If you did not initiate this session, revoke all tokens immediately via Port 9090"*).
  - Primary button to appliance control plane.

---

## Responsive Email Template Blueprint (HTML / MJML / Text)

```html
<!-- Wrapper Table for Universal Email Client Compatibility -->
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <tr>
    <td align="center" style="padding: 24px 12px;">
      <table width="100%" max-width="600" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #ffffff; border-radius: 8px; border: 1px solid #e4e4e7; overflow: hidden;">
        <!-- Header -->
        <tr>
          <td style="padding: 24px; border-bottom: 1px solid #f4f4f5;">
            <span style="font-size: 16px; font-weight: 700; color: #09090b;">Project Baseplate</span>
          </td>
        </tr>
        <!-- Main Message -->
        <tr>
          <td style="padding: 32px 24px;">
            <h1 style="font-size: 20px; font-weight: 600; color: #09090b; margin: 0 0 16px 0;">New Purchase Order #PO-9042 Issued</h1>
            <p style="font-size: 14px; line-height: 1.5; color: #71717a; margin: 0 0 24px 0;">
              A new purchase order has been approved and issued to your vendor account. Please review the item specifications and confirm delivery dates.
            </p>
            <!-- Summary Tile -->
            <table width="100%" cellpadding="12" cellspacing="0" style="background-color: #fafafa; border-radius: 6px; margin-bottom: 24px;">
              <tr>
                <td style="font-size: 13px; color: #71717a;">Total Amount</td>
                <td align="right" style="font-size: 16px; font-weight: 700; color: #09090b; font-family: monospace;">$48,500.00</td>
              </tr>
            </table>
            <!-- CTA Button -->
            <table cellpadding="0" cellspacing="0" role="presentation">
              <tr>
                <td style="background-color: #18181b; border-radius: 6px; text-align: center;">
                  <a href="#" style="display: inline-block; padding: 12px 24px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">Acknowledge & Confirm Order</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
```
