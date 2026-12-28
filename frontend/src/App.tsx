import { Navigate, Route, Routes } from 'react-router-dom';
import { AssessmentPage as LegacyAssessmentTestPage } from './legacy/LegacyAssessmentTestPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { PracticeSetupPage } from './pages/PracticeSetupPage';
import { AiCoachPage } from './pages/AiCoachPage';
import { ProgressPage } from './pages/ProgressPage';
import { ReadingAssessmentPage } from './pages/ReadingAssessmentPage';
import { RegisterPage } from './pages/RegisterPage';
import { SignInPage } from './pages/SignInPage';
import { SpeechAssessmentResultsPage } from './pages/SpeechAssessmentResultsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/practice" element={<PracticeSetupPage />} />
      <Route path="/assess" element={<ReadingAssessmentPage />} />
      <Route path="/results" element={<SpeechAssessmentResultsPage />} />
      <Route path="/progress" element={<ProgressPage />} />
      <Route path="/ai-coach" element={<AiCoachPage />} />
      <Route path="/legacy-assess" element={<LegacyAssessmentTestPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
