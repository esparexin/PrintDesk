import { OTP_POLICY } from '@printdesk/contracts';
import { OtpAuthScreen } from '../../components/auth/OtpAuthScreen';

export default function LoginPage() {
  return (
    <OtpAuthScreen
      heading="Operator sign in"
      subtitle={`Enter your work email to receive a ${OTP_POLICY.length}-digit verification code.`}
    />
  );
}
