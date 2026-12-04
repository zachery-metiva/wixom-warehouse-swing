import { AuthCard } from "../AuthCard";
import { ResetForm } from "./ResetForm";

export const metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="NEW PASSWORD" lead="Choose a new password. It changes your door app password too, since it's the same staff account.">
      <ResetForm />
    </AuthCard>
  );
}
