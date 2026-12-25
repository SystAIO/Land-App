interface OtpTemplateInput {
  name?: string | null;
  otp: string;
  expiryMinutes: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function layout(title: string, heading: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f3ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1c2420;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f3ef;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background-color:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e6e4dc;">
          <tr>
            <td style="background-color:#143d2b;padding:26px 32px;">
              <div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.4px;">SystIO Land</div>
              <div style="font-size:11px;color:#c9dfd2;margin-top:4px;">Find the ground you grow on.</div>
            </td>
          </tr>
          <tr>
            <td style="padding:34px 32px 12px;">
              <h1 style="margin:0;font-size:24px;line-height:30px;font-weight:800;color:#143d2b;">${escapeHtml(heading)}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 32px;">
              <p style="margin:0;font-size:11px;line-height:17px;color:#7d857f;">
                If you didn’t request this email, you can safely ignore it. Never share this code with anyone.
              </p>
              <div style="margin-top:20px;padding-top:16px;border-top:1px solid #eceae2;font-size:10px;color:#9aa19b;">
                © SystIO Land · Premium Indian property marketplace
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function otpBlock(otp: string): string {
  return `<div style="margin:26px 0;text-align:center;">
  <div style="display:inline-block;padding:16px 34px;border-radius:14px;background-color:#eef6f1;border:1px solid #c7dfd0;font-size:34px;font-weight:800;letter-spacing:8px;color:#143d2b;">${escapeHtml(otp)}</div>
</div>`;
}

export function verificationOtpTemplate({ name, otp, expiryMinutes }: OtpTemplateInput) {
  const greeting = name && name.trim() ? `Hi ${escapeHtml(name.trim())},` : 'Hello,';
  const html = layout(
    'Verify your SystIO Land email',
    'Verify your email address',
    `<p style="margin:14px 0 0;font-size:14px;line-height:22px;color:#4a544e;">
      ${greeting} Enter the 6-digit code below in the SystIO Land app to verify your email and finish creating your account.
    </p>
    ${otpBlock(otp)}
    <p style="margin:0;font-size:12px;line-height:19px;color:#7d857f;">
      This code expires in <strong>${expiryMinutes} minutes</strong>. If you didn’t create an account, ignore this message.
    </p>`
  );
  return {
    subject: 'Verify your SystIO Land email',
    html,
    text: `${greeting}\n\nYour SystIO Land email verification code is: ${otp}\n\nThis code expires in ${expiryMinutes} minutes. If you didn't create an account, ignore this message.`,
  };
}

export function passwordResetOtpTemplate({ name, otp, expiryMinutes }: OtpTemplateInput) {
  const greeting = name && name.trim() ? `Hi ${escapeHtml(name.trim())},` : 'Hello,';
  const html = layout(
    'Reset your SystIO Land password',
    'Reset your password',
    `<p style="margin:14px 0 0;font-size:14px;line-height:22px;color:#4a544e;">
      ${greeting} We received a request to reset your SystIO Land password. Enter the 6-digit code below in the app to choose a new password.
    </p>
    ${otpBlock(otp)}
    <p style="margin:0;font-size:12px;line-height:19px;color:#7d857f;">
      This code expires in <strong>${expiryMinutes} minutes</strong>. If you didn’t request a password reset, you can safely ignore this email and your password will remain unchanged.
    </p>`
  );
  return {
    subject: 'Reset your SystIO Land password',
    html,
    text: `${greeting}\n\nYour SystIO Land password reset code is: ${otp}\n\nThis code expires in ${expiryMinutes} minutes. If you didn't request a password reset, ignore this message.`,
  };
}

export function welcomeTemplate({ name }: { name: string }) {
  const greeting = name && name.trim() ? `Hi ${escapeHtml(name.trim())},` : 'Hello,';
  const html = layout(
    'Welcome to SystIO Land',
    'Your account is ready',
    `<p style="margin:14px 0 0;font-size:14px;line-height:22px;color:#4a544e;">
      ${greeting} Your email is verified and your SystIO Land account is active. You can now explore verified properties, save favourites and list your own land.
    </p>`
  );
  return {
    subject: 'Welcome to SystIO Land',
    html,
    text: `${greeting}\n\nYour email is verified and your SystIO Land account is active.`,
  };
}
