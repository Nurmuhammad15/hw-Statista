import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import AdminShell from './components/layout/AdminShell';
import { RequireRole } from './components/layout/Guards';
import { PageLoader } from './components/ui';
import Landing, { Features } from './pages/public/Landing';
import StudentLogin from './pages/public/StudentLogin';
import TeacherLogin from './pages/public/TeacherLogin';
import AdminLogin from './pages/admin/AdminLogin';
import NotFound from './pages/public/NotFound';
import { useAuth } from './context/AuthContext';

// Katta sahifalar kerak bo'lganda yuklanadi (WebRTC/PDF kodi bosh sahifani og'irlashtirmaydi).
const LiveRoom = lazy(() => import('./features/room/LiveRoom'));
const StudentDashboard = lazy(() => import('./pages/student/Dashboard'));
const StudentLessons = lazy(() => import('./pages/student/Lessons'));
const StudentHomework = lazy(() => import('./pages/student/Homework'));
const StudentHomeworkDetail = lazy(() => import('./pages/student/HomeworkDetail'));
const StudentProgress = lazy(() => import('./pages/student/Progress'));
const Leaderboard = lazy(() => import('./pages/student/Leaderboard'));
const Notifications = lazy(() => import('./pages/student/Notifications'));
const Messages = lazy(() => import('./pages/Messages'));
const StudentSettings = lazy(() => import('./pages/student/Settings'));
const TeacherDashboard = lazy(() => import('./pages/teacher/Dashboard'));
const TeacherGroups = lazy(() => import('./pages/teacher/Groups'));
const TeacherGroupDetail = lazy(() => import('./pages/teacher/GroupDetail'));
const TeacherLessons = lazy(() => import('./pages/teacher/Lessons'));
const TeacherHomework = lazy(() => import('./pages/teacher/Homework'));
const TeacherHomeworkDetail = lazy(() => import('./pages/teacher/HomeworkDetail'));
const TeacherAnalytics = lazy(() => import('./pages/teacher/Analytics'));
const TeacherSettings = lazy(() => import('./pages/teacher/Settings'));
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const AdminSchoolDetail = lazy(() => import('./pages/admin/SchoolDetail'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));

function RequireUser({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <PageLoader />;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/features" element={<Features />} />
        <Route path="/login" element={<StudentLogin />} />
        <Route path="/join" element={<Navigate to="/login" replace />} />
        <Route path="/teacher/login" element={<TeacherLogin />} />
        <Route path="/admin/login" element={<AdminLogin />} />

        <Route element={<RequireRole role="student" />}>
          <Route path="/app" element={<AppShell />}>
            <Route index element={<StudentDashboard />} />
            <Route path="lessons" element={<StudentLessons />} />
            <Route path="homework" element={<StudentHomework />} />
            <Route path="homework/:id" element={<StudentHomeworkDetail />} />
            <Route path="progress" element={<StudentProgress />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="messages" element={<Messages />} />
            <Route path="settings" element={<StudentSettings />} />
          </Route>
        </Route>

        <Route element={<RequireRole role="teacher" />}>
          <Route path="/teacher" element={<AppShell />}>
            <Route index element={<TeacherDashboard />} />
            <Route path="groups" element={<TeacherGroups />} />
            <Route path="groups/:id" element={<TeacherGroupDetail />} />
            <Route path="lessons" element={<TeacherLessons />} />
            <Route path="homework" element={<TeacherHomework />} />
            <Route path="homework/:id" element={<TeacherHomeworkDetail />} />
            <Route path="analytics" element={<TeacherAnalytics />} />
            <Route path="messages" element={<Messages />} />
            <Route path="settings" element={<TeacherSettings />} />
          </Route>
        </Route>

        <Route element={<RequireRole role="admin" />}>
          <Route path="/admin" element={<AdminShell />}>
            <Route index element={<AdminDashboard />} />
            <Route path="schools/:id" element={<AdminSchoolDetail />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
        </Route>

        <Route path="/room/:lessonId" element={<RequireUser><LiveRoom /></RequireUser>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
