import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { appTheme } from './theme';
import './App.css';
import ProtectedRoute from './components/ProtectedRoute';
import MainLayout from './layouts/MainLayout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Factory from './pages/factory/Factory';
import FactoryDetail from './pages/factory/FactoryDetail';
import Department from './pages/department/Department';
import Personnel from './pages/personnel/Personnel';
import PersonnelDetail from './pages/personnel/PersonnelDetail';
import Capacity from './pages/capacity/Capacity';
import CapacityDetail from './pages/capacity/CapacityDetail';
import PieceWorkReview from './pages/capacity/PieceWorkReview';
import StyleArchive from './pages/style/StyleArchive';
import StyleDetail from './pages/style/StyleDetail';
import GroupCapacityEntry from './pages/capacity/GroupCapacityEntry';
import Salary from './pages/salary/Salary';
import WeChatCallback from './pages/WeChatCallback';
import WeChatBind from './pages/WeChatBind';
import JoinFactory from './pages/JoinFactory';
import PersonalSettings from './pages/PersonalSettings';
import AiSettings from './pages/AiSettings';

function App() {
  return (
    <ConfigProvider locale={zhCN} theme={appTheme}>
      <AntdApp>
        <Router>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/join" element={<JoinFactory />} />
            <Route path="/auth/wechat/callback" element={<WeChatCallback />} />
            <Route path="/auth/wechat/bind" element={<WeChatBind />} />
            <Route path="/h5/group-capacity-entry" element={<ConfigProvider theme={{ token: { fontSize: 16, controlHeight: 44, controlHeightLG: 48, colorTextSecondary: '#595959' } }}><GroupCapacityEntry /></ConfigProvider>} />
            <Route path="/" element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="factory" element={<Factory />} />
              <Route path="factory/:id" element={<FactoryDetail />} />
              <Route path="department" element={<Department />} />
              <Route path="personnel" element={<Personnel />} />
              <Route path="personnel/:id" element={<PersonnelDetail />} />
              <Route path="styles" element={<StyleArchive />} />
              <Route path="styles/:id" element={<StyleDetail />} />
              <Route path="capacity" element={<ConfigProvider theme={{ token: { fontSize: 16, controlHeight: 44, controlHeightLG: 48, colorTextSecondary: '#595959' } }}><Capacity /></ConfigProvider>} />
              <Route path="capacity/:id" element={<ConfigProvider theme={{ token: { fontSize: 16, controlHeight: 44, controlHeightLG: 48, colorTextSecondary: '#595959' } }}><CapacityDetail /></ConfigProvider>} />
              <Route path="piece-work-review" element={<PieceWorkReview />} />
              <Route path="salary" element={<Salary />} />
              <Route path="personal-settings" element={<PersonalSettings />} />
              <Route
                path="ai-settings"
                element={<ProtectedRoute requiredRole="SUPER_ADMIN"><AiSettings /></ProtectedRoute>}
              />
            </Route>
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </Router>
      </AntdApp>
    </ConfigProvider>
  );
}

export default App;
