import RetentionSettings from "../components/api/RetentionSettings";
import BackupSettings from "../components/api/BackupSettings";
import EnvironmentSettings from "../components/api/EnvironmentSettings";
import PageHeader from "../components/common/PageHeader";
import AllowedTargetsEditor from "../components/api/AllowedTargetsEditor";
import "./SettingsPage.css";

export default function SettingsPage() {
    return <main className="settings-page">
        <PageHeader title="설정" description="성능 테스트 도구의 공통 설정을 관리합니다." />
        <div className="settings-body">
        <EnvironmentSettings />
        <AllowedTargetsEditor />
        <BackupSettings />
        <RetentionSettings />
        </div>
    </main>;
}
