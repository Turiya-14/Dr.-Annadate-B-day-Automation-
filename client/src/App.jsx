// App.jsx — which screen to show for which address.
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import People from './pages/People.jsx';
import Upload from './pages/Upload.jsx';
import Messages from './pages/Messages.jsx';
import Settings from './pages/Settings.jsx';

export default function App() {
  const { loggedIn } = useAuth();

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={loggedIn ? <Navigate to="/" replace /> : <Login />} />
        {/* Every other screen needs a login */}
        <Route element={loggedIn ? <Layout /> : <Navigate to="/login" replace />}>
          <Route index element={<Dashboard />} />
          <Route path="people" element={<People />} />
          <Route path="upload" element={<Upload />} />
          <Route path="messages" element={<Messages />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
