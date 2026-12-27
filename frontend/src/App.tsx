import { Navigate, Route, Routes } from 'react-router-dom';
import { AssessmentPage } from './pages/AssessmentPage';
import { LandingPage } from './pages/LandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { RegisterPage } from './pages/RegisterPage';
import { SignInPage } from './pages/SignInPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/assess" element={<AssessmentPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
