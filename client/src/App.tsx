import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PultProvider } from './context/PultContext';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { LeadsPage } from './pages/LeadsPage';
import { BookingsPage } from './pages/BookingsPage';
import { DirectPage } from './pages/DirectPage';
import { MetrikaPage } from './pages/MetrikaPage';
import { WebmasterPage } from './pages/WebmasterPage';
import { BlogPage } from './pages/BlogPage';
import { SeoPagesPage } from './pages/SeoPagesPage';
import { DialogsPage } from './pages/DialogsPage';
import { ScriptsPage } from './pages/ScriptsPage';
import { PricesPage } from './pages/PricesPage';
import { SettingsPage } from './pages/SettingsPage';
import { MetaAgentPage } from './pages/MetaAgentPage';
import { SiteSettingsPage } from './pages/SiteSettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <PultProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/leads" element={<LeadsPage />} />
            <Route path="/leads/:channel" element={<LeadsPage />} />
            <Route path="/bookings" element={<BookingsPage />} />
            <Route path="/direct" element={<DirectPage />} />
            <Route path="/metrika" element={<MetrikaPage />} />
            <Route path="/seo/webmaster" element={<WebmasterPage />} />
            <Route path="/seo/blog" element={<BlogPage />} />
            <Route path="/seo/pages" element={<SeoPagesPage />} />
            <Route path="/dialogs" element={<DialogsPage />} />
            <Route path="/agent/scripts" element={<ScriptsPage />} />
            <Route path="/agent/prices" element={<PricesPage />} />
            <Route path="/agent/settings" element={<SettingsPage />} />
            <Route path="/settings/site" element={<SiteSettingsPage />} />
            <Route path="/meta" element={<MetaAgentPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </PultProvider>
    </BrowserRouter>
  );
}
export default App;
