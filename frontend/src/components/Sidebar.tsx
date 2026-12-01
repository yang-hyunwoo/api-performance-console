
import { NavLink } from "react-router-dom";
import {
    FolderOpen,
    ShieldCheck,
    Zap,
    Workflow,
    History,
    Settings,
    Activity,
} from "lucide-react";

import "./Sidebar.css";

const menus = [
    { path: "/dashboard", label: "통합 대시보드", icon: Activity },
    { path: "/projects", label: "프로젝트 관리", icon: FolderOpen },
    { path: "/projects/auth-profiles", label: "인증 프로필 관리", icon: ShieldCheck },
    { path: "/single", label: "단일 API 테스트", icon: Zap },
    { path: "/scenario", label: "시나리오 테스트", icon: Workflow },
    { path: "/collections", label: "테스트 Collection", icon: FolderOpen },
    { path: "/history", label: "테스트 이력", icon: History },
    { path: "/settings", label: "설정", icon: Settings },
];

export default function Sidebar() {
    return (
        <aside className="sidebar">
            <div className="sidebar-brand">
                <Activity size={22} />
                <span>API Performance <small>v1.0.0-rc.1</small></span>
            </div>

            <nav className="sidebar-nav">
                {menus.map(({ path, label, icon: Icon }) => (
                    <NavLink
                        key={path}
                        to={path}
                        end
                        className={({ isActive }) =>
                            `sidebar-link ${isActive ? "active" : ""}`
                        }
                    >
                        <Icon size={18} />
                        <span>{label}</span>
                    </NavLink>
                ))}
            </nav>
        </aside>
    );
}
