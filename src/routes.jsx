// The signed-in app's page routes (children of the App shell route). Shared by
// src/main.jsx and the test harness so both render exactly the same pages.

import { lazy } from 'react';
import { Navigate, useLocation } from 'react-router-dom';

// Every page is its own chunk: a first visit downloads the shell + the page you open; the
// rest are fetched on demand (and warmed while idle — see lib/prefetch.js).
const loaders = {
  Inbox: () => import('./pages/Inbox.jsx'),
  Employee: () => import('./pages/Employee.jsx'),
  Read: () => import('./pages/Read.jsx'),
  OpenReadPdf: () => import('./pages/OpenReadPdf.jsx'),
  Drive: () => import('./pages/Drive.jsx'),
  RoomControl: () => import('./pages/RoomControl.jsx'),
  Dashboard: () => import('./pages/Dashboard.jsx'),
  Calendar: () => import('./pages/Calendar.jsx'),
  ToDo: () => import('./pages/ToDo.jsx'),
  Businesses: () => import('./pages/Businesses.jsx'),
  Projects: () => import('./pages/Projects.jsx'),
  ProjectDetail: () => import('./pages/ProjectDetail.jsx'),
  Crm: () => import('./pages/Crm.jsx'),
  Knowledge: () => import('./pages/Knowledge.jsx'),
  Settings: () => import('./pages/Settings.jsx'),
  Health: () => import('./pages/health/Health.jsx'),
  Finance: () => import('./pages/finance/Finance.jsx'),
  Socials: () => import('./pages/socials/Socials.jsx'),
  YouTube: () => import('./pages/socials/YouTube.jsx'),
  Instagram: () => import('./pages/socials/Instagram.jsx'),
  X: () => import('./pages/socials/X.jsx'),
  TikTok: () => import('./pages/socials/TikTok.jsx'),
};
// Public only. Keep marketing assets out of the signed-in prefetch queue.
export const ClientDocument = lazy(() => import('./pages/ClientDocument.jsx'));
export const Landing = lazy(() => import('./pages/Landing.jsx'));
// Public business pages: a lead form and a review request. Customers never sign in.
export const PublicForm = lazy(() => import('./pages/PublicForm.jsx'));
export const PublicReview = lazy(() => import('./pages/PublicReview.jsx'));
const Today = lazy(() => import('./pages/Today.jsx'));
const Ventures = lazy(() => import('./pages/Ventures.jsx'));
const Studio = lazy(() => import('./pages/Studio.jsx'));
const Life = lazy(() => import('./pages/Life.jsx'));
const Welcome = lazy(() => import('./pages/Welcome.jsx'));
const Dashboard = lazy(loaders.Dashboard);
const Inbox = lazy(loaders.Inbox);
const Employee = lazy(loaders.Employee);
const Read = lazy(loaders.Read);
const OpenReadPdf = lazy(loaders.OpenReadPdf);
const Drive = lazy(loaders.Drive);
const RoomControl = lazy(loaders.RoomControl);
const Calendar = lazy(loaders.Calendar);
const ToDo = lazy(loaders.ToDo);
const Businesses = lazy(loaders.Businesses);
const Projects = lazy(loaders.Projects);
const ProjectDetail = lazy(loaders.ProjectDetail);
const Crm = lazy(loaders.Crm);
const Knowledge = lazy(loaders.Knowledge);
const Settings = lazy(loaders.Settings);
const Health = lazy(loaders.Health);
const Finance = lazy(loaders.Finance);
const Socials = lazy(loaders.Socials);
const YouTube = lazy(loaders.YouTube);
const Instagram = lazy(loaders.Instagram);
const X = lazy(loaders.X);
const TikTok = lazy(loaders.TikTok);

// Order = prefetch order (most-visited first). Dashboard loads with the first render.
export const pageLoaders = [
  loaders.Inbox,
  loaders.Employee,
  loaders.Drive,
  loaders.Read,
  loaders.OpenReadPdf,
  loaders.RoomControl,
  loaders.ToDo,
  loaders.Calendar,
  loaders.Knowledge,
  loaders.Businesses,
  loaders.Projects,
  loaders.ProjectDetail,
  loaders.Crm,
  loaders.Settings,
  loaders.Health,
  loaders.Finance,
  loaders.Socials,
  loaders.YouTube,
  loaders.Instagram,
  loaders.X,
  loaders.TikTok,
];

function LegacyKnowledgeRoute() {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: '/context', search, hash }} />;
}

function LegacyTaskRoute() {
  const { pathname, search, hash } = useLocation();
  return <Navigate replace to={{ pathname: pathname.replace(/^\/todo/i, '/calendar/board'), search, hash }} />;
}

export const appChildren = [
  { path: 'inbox', element: <Inbox /> },
  // Agency and the merged Business page became Businesses on 2026-12-27; projects keep /projects.
  { path: 'agency', element: <Navigate to="/businesses" replace /> },
  { path: 'business', element: <Navigate to="/businesses" replace /> },
  { path: 'employees/:id', element: <Employee /> },
  { path: 'read', element: <Read /> },
  { path: 'read/:bookId', element: <OpenReadPdf /> },
  { path: 'drive', element: <Drive /> },
  { path: 'room', element: <RoomControl /> },
  { index: true, element: <Navigate to="/today" replace /> },
  { path: 'today', element: <Today /> },
  { path: 'ventures', element: <Ventures /> },
  { path: 'studio', element: <Studio /> },
  { path: 'life', element: <Life /> },
  { path: 'welcome', element: <Welcome /> },
  { path: 'dashboard', element: <Dashboard /> },
  { path: 'calendar', element: <Calendar /> },
  { path: 'calendar/board/:boardId?', element: <ToDo /> },
  { path: 'todo/:boardId?', element: <LegacyTaskRoute /> },
  { path: 'habits', element: <Navigate to="/health#habits" replace /> },
  { path: 'businesses', element: <Businesses /> },
  { path: 'businesses/:id/:tab?', element: <ProjectDetail /> },
  { path: 'projects', element: <Projects /> },
  { path: 'projects/:id/:tab?', element: <ProjectDetail /> },
  { path: 'context', element: <Knowledge /> },
  { path: 'knowledge', element: <LegacyKnowledgeRoute /> },
  { path: 'crm/:boardId?', element: <Crm /> },
  { path: 'health', element: <Health /> },
  // Existing links open the combined page at their section; queries are retained.
  { path: 'health/nutrition', element: <Health /> },
  { path: 'health/supplements', element: <Health /> },
  { path: 'health/fitness', element: <Health /> },
  { path: 'finance', element: <Finance /> },
  // Finance is one page; the old sub-pages open it at their section.
  { path: 'finance/networth', element: <Navigate to="/finance#assets" replace /> },
  { path: 'finance/budget', element: <Navigate to="/finance#cashflow" replace /> },
  { path: 'finance/investing', element: <Navigate to="/finance#investing" replace /> },
  { path: 'finance/debt', element: <Navigate to="/finance" replace /> },
  { path: 'socials', element: <Socials /> },
  // Kept so older links (and the OAuth callback) still land on the overview.
  { path: 'socials/youtube', element: <Socials /> },
  { path: 'socials/youtube/:id', element: <YouTube /> },
  { path: 'socials/instagram', element: <Socials /> },
  { path: 'socials/instagram/:id', element: <Instagram /> },
  { path: 'socials/x', element: <Socials /> },
  { path: 'socials/x/:id', element: <X /> },
  { path: 'socials/tiktok', element: <Socials /> },
  { path: 'socials/tiktok/:id', element: <TikTok /> },
  { path: 'settings', element: <Settings /> },
  { path: '*', element: <Dashboard /> },
];
