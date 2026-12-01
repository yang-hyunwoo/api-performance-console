import CollectionsPage from "../pages/CollectionsPage";
import AuthProfilesPage from "../pages/AuthProfilesPage";
import ProjectsPage from "../pages/ProjectsPage";
import { createBrowserRouter, Navigate } from "react-router-dom";

import MainLayout from "../layouts/MainLayout";
import SingleApiTestPage from "../pages/SingleApiTestPage";
import ScenarioTestPage from "../pages/ScenarioTestPage";
import TestHistoryDetailPage from "../pages/TestHistoryDetailPage";
import TestHistoryPage from "../pages/TestHistoryPage";
import DashboardPage from "../pages/DashboardPage";
import SettingsPage from "../pages/SettingsPage";

export const router = createBrowserRouter([
    {
        path: "/",
        element: <MainLayout />,
        children: [
            { path: "dashboard", element: <DashboardPage /> },
            { path: "projects", element: <ProjectsPage /> },
            { path: "collections", element: <CollectionsPage /> },
            { path: "projects/auth-profiles", element: <AuthProfilesPage /> },
            {
                index: true,
                element: <Navigate to="/single" replace />,
            },
            {
                path: "single",
                element: <SingleApiTestPage />,
            },
            {
                path: "scenario",
                element: <ScenarioTestPage />,
            },
            // {
            //     path: "dashboard",
            //     element: <DashboardPage />,
            // },
            {
                path: "history",
                element: <TestHistoryPage />,
            },
            {
                path: "history/:runId",
                element: <TestHistoryDetailPage />,
            },
            {
                path: "settings",
                element: <SettingsPage />,
            },
            {
                path: "*",
                element: <Navigate to="/single" replace />,
            },
        ],
    },
]);