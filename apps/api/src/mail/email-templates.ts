function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(params: {
  preheader: string;
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
  heading: string;
  bodyHtml: string;
  ctaUrl?: string;
  ctaLabel?: string;
}): string {
  const cta =
    params.ctaUrl && params.ctaLabel
      ? `
      <tr>
        <td align="center" style="padding:24px 0 8px;">
          <a href="${escapeHtml(params.ctaUrl)}" target="_blank" style="display:inline-block;background-color:#6d28d9;border:1px solid #6d28d9;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </td>
      </tr>
      <tr>
        <td align="center" style="padding:6px 0 0;font-size:11px;line-height:1.5;color:#6b6478;word-break:break-all;">
          Or copy this link: <a href="${escapeHtml(params.ctaUrl)}" style="color:#6d28d9;text-decoration:underline;">${escapeHtml(params.ctaUrl)}</a>
        </td>
      </tr>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f2f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#181028;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f2f8;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e7e2f0;border-radius:20px;overflow:hidden;">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height:6px;background-color:#8340df;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Header (high contrast in both Light & Gmail Dark Mode) -->
          <tr>
            <td style="background-color:#ffffff;padding:28px 28px 18px;text-align:center;border-bottom:1px solid #ece8f3;">
              <div style="margin-bottom:12px;">
                <span style="display:inline-block;background-color:#f3ecfc;border:1px solid #dfd0f8;border-radius:999px;padding:5px 14px;font-size:12px;font-weight:800;letter-spacing:1.4px;color:#5b21b6;text-transform:uppercase;">
                  Spotlight Production
                </span>
              </div>
              <div style="margin-bottom:10px;">
                <span style="display:inline-block;background-color:${params.badgeBg};color:${params.badgeColor};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;padding:4px 12px;border-radius:999px;">
                  ${escapeHtml(params.badgeText)}
                </span>
              </div>
              <h1 style="margin:8px 0 0;font-size:24px;line-height:1.25;font-weight:800;color:#181028;letter-spacing:-0.4px;">
                ${escapeHtml(params.heading)}
              </h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="background-color:#ffffff;padding:24px 28px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${params.bodyHtml}
                ${cta}
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="background-color:#faf9fc;border-top:1px solid #ece8f3;padding:18px 28px;text-align:center;font-size:12px;line-height:1.6;color:#6b6478;">
              <div style="font-weight:700;color:#3d364a;margin-bottom:4px;">Spotlight Production</div>
              <div>Each QR pass is valid for single entry at the gate. Please keep your ticket link private.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderBookingConfirmedHtml(params: {
  customerName: string;
  bookingCode: string;
  eventTitle: string;
  when: string;
  venueName: string;
  city: string;
  ticketsCount: number;
  ticketLink: string;
}): string {
  const passWord = params.ticketsCount === 1 ? 'pass' : 'passes';
  const bodyHtml = `
    <tr>
      <td style="font-size:15px;line-height:1.6;color:#3d364a;padding-bottom:18px;">
        Hi <strong style="color:#181028;">${escapeHtml(params.customerName)}</strong>, your spot is locked in! Present your QR ${passWord} at the gate for instant check-in.
      </td>
    </tr>
    <tr>
      <td style="background-color:#faf9fc;border:1px solid #e4d8fa;border-radius:14px;padding:18px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td style="padding-bottom:12px;border-bottom:1px dashed #d6c3f7;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#5b21b6;">Booking ID</div>
              <div style="font-size:20px;font-weight:800;color:#181028;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-top:2px;">
                ${escapeHtml(params.bookingCode)}
              </div>
            </td>
            <td align="right" style="padding-bottom:12px;border-bottom:1px dashed #d6c3f7;vertical-align:top;">
              <span style="display:inline-block;background-color:#f3ecfc;border:1px solid #dfd0f8;color:#5b21b6;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;">
                ${params.ticketsCount} QR ${passWord}
              </span>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="padding-top:14px;">
              <div style="font-size:17px;font-weight:800;color:#181028;margin-bottom:6px;">
                ${escapeHtml(params.eventTitle)}
              </div>
              <div style="font-size:13px;line-height:1.7;color:#4a4358;">
                <strong style="color:#181028;">When:</strong> ${escapeHtml(params.when)}<br />
                <strong style="color:#181028;">Venue:</strong> ${escapeHtml(params.venueName)}, ${escapeHtml(params.city)}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding-top:16px;font-size:13px;line-height:1.6;color:#5c556a;">
        Use the button below anytime to view your individual QR tickets or download a printable PDF copy.
      </td>
    </tr>
  `;
  return layout({
    preheader: `Confirmed! ${params.ticketsCount} QR ${passWord} for ${params.eventTitle} (${params.bookingCode})`,
    badgeText: 'Booking Confirmed',
    badgeBg: '#dcfce7',
    badgeColor: '#166534',
    heading: "You're going to the show!",
    bodyHtml,
    ctaUrl: params.ticketLink,
    ctaLabel: 'View QR Passes & PDF',
  });
}

export function renderOtpEmailHtml(params: { code: string; email: string }): string {
  const bodyHtml = `
    <tr>
      <td style="font-size:15px;line-height:1.6;color:#3d364a;padding-bottom:18px;text-align:center;">
        Use this 6-digit verification code to sign in to your Spotlight account (<strong style="color:#181028;">${escapeHtml(params.email)}</strong>):
      </td>
    </tr>
    <tr>
      <td align="center" style="padding:8px 0 20px;">
        <div style="display:inline-block;background-color:#f3ecfc;border:1px solid #dfd0f8;border-radius:14px;padding:16px 28px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#5b21b6;">
          ${escapeHtml(params.code)}
        </div>
      </td>
    </tr>
    <tr>
      <td style="font-size:13px;line-height:1.6;color:#5c556a;text-align:center;">
        This code expires in <strong style="color:#181028;">10 minutes</strong>. If you didn’t request this, you can safely ignore this email.
      </td>
    </tr>
  `;
  return layout({
    preheader: `Your Spotlight verification code is ${params.code}`,
    badgeText: 'Sign-in Code',
    badgeBg: '#f3ecfc',
    badgeColor: '#5b21b6',
    heading: 'Verify your email',
    bodyHtml,
  });
}

export function renderAdminInviteEmailHtml(params: {
  name: string;
  email: string;
  roleLabel: string;
  tempPassword: string;
  loginUrl: string;
}): string {
  const bodyHtml = `
    <tr>
      <td style="font-size:15px;line-height:1.6;color:#3d364a;padding-bottom:18px;">
        Hi <strong style="color:#181028;">${escapeHtml(params.name)}</strong>, you’ve been invited to the <strong>Spotlight</strong> team as <strong style="color:#5b21b6;">${escapeHtml(params.roleLabel)}</strong>.
      </td>
    </tr>
    <tr>
      <td style="background-color:#faf9fc;border:1px solid #e4d8fa;border-radius:14px;padding:18px 20px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#5b21b6;">Sign-in email</div>
        <div style="font-size:15px;font-weight:700;color:#181028;margin-top:2px;">
          ${escapeHtml(params.email)}
        </div>
        <div style="height:12px;"></div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#5b21b6;">Temporary password</div>
        <div style="font-size:17px;font-weight:800;color:#181028;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-top:2px;">
          ${escapeHtml(params.tempPassword)}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding-top:16px;font-size:13px;line-height:1.6;color:#5c556a;">
        Because this is a team account, choose <strong>Continue</strong> after entering your email and then sign in with the temporary password above. Please change your password from Account settings after your first login.
      </td>
    </tr>
  `;
  return layout({
    preheader: `You're invited to Spotlight as ${params.roleLabel}`,
    badgeText: `Invited · ${params.roleLabel}`,
    badgeBg: '#f3ecfc',
    badgeColor: '#5b21b6',
    heading: 'Welcome to the team',
    bodyHtml,
    ctaUrl: params.loginUrl,
    ctaLabel: 'Open Spotlight Console',
  });
}

export function renderBookingRefundedHtml(params: {
  customerName: string;
  bookingCode: string;
  eventTitle: string;
  refundAmountINR: string;
}): string {
  const bodyHtml = `
    <tr>
      <td style="font-size:15px;line-height:1.6;color:#3d364a;padding-bottom:18px;">
        Hi <strong style="color:#181028;">${escapeHtml(params.customerName)}</strong>, we've processed your refund for <strong style="color:#181028;">${escapeHtml(params.eventTitle)}</strong>.
      </td>
    </tr>
    <tr>
      <td style="background-color:#faf9fc;border:1px solid #e7e2f0;border-radius:14px;padding:18px 20px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#6b6478;">Booking ID</div>
        <div style="font-size:18px;font-weight:800;color:#181028;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-top:2px;">
          ${escapeHtml(params.bookingCode)}
        </div>
        <div style="height:12px;"></div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#6b6478;">Refund Amount</div>
        <div style="font-size:22px;font-weight:800;color:#181028;margin-top:2px;">
          ₹${escapeHtml(params.refundAmountINR)}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding-top:16px;font-size:13px;line-height:1.6;color:#5c556a;">
        The amount should reflect in your original payment method within <strong style="color:#181028;">5–7 business days</strong>. Your QR passes for this booking are now inactive.
      </td>
    </tr>
  `;
  return layout({
    preheader: `Refund of ₹${params.refundAmountINR} processed for booking ${params.bookingCode}`,
    badgeText: 'Refund Processed',
    badgeBg: '#fef3c7',
    badgeColor: '#92400e',
    heading: 'Your refund is on the way',
    bodyHtml,
  });
}
