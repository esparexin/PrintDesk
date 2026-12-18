import { OTP_POLICY } from '@printdesk/contracts';
import { OtpAuthScreen } from '../../../components/auth/OtpAuthScreen';
import { AUTH_NAV_ROUTES } from '../../../lib/site/navigation';

export default function AdminLoginPage() {
  return (
    <OtpAuthScreen
      heading="Platform Admin sign in"
      subtitle={`Enter an authorized platform administrator email to receive a ${OTP_POLICY.length}-digit verification code.`}
      emailPlaceholder="admin@palnadu.dev"
      redirectTo={AUTH_NAV_ROUTES.admin}
      requireSuperAdmin
    />
  );
}
