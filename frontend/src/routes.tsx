import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Dashboard } from './pages/Dashboard';
import { useAuth } from './context/AuthContext';
import { Login } from './pages/Login';
import { Root } from './pages/Root';
import { MyVehicles } from './pages/MyVehicles';
import { BookingFlow } from './pages/BookingFlow';
import { MyOrders } from './pages/MyOrders';
import { ManagerOrders } from './pages/ManagerOrders';
import { MechanicWorkplace } from './pages/MechanicWorkplace';
import { Analytics } from './pages/Analytics';
import { Finance } from './pages/Finance';
import { Admin } from './pages/Admin';
import { Profile } from './pages/Profile';
import { ManagerParts } from './pages/ManagerParts';
import { ManagerServices } from './pages/ManagerServices';
import { ManagerBays } from './pages/ManagerBays';
import { DataImport } from './pages/DataImport';
import { OrderPrint } from './pages/OrderPrint';
import type { UserRole } from './lib/format';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { token, loading } = useAuth();

  if (!token) return <Navigate to="/login" replace />;
  if (loading) return <p className="p-8 text-center text-gray-600">Зʼєднуємось із сервером...</p>;
  return <>{children}</>;
};

const GuestRoute = ({ children }: { children: React.ReactNode }) => {
  const { token } = useAuth();
  return token ? <Navigate to="/" replace /> : <>{children}</>;
};

const only = (roles: UserRole[], page: React.ReactNode) => <RoleRoute roles={roles}>{page}</RoleRoute>;

const RoleRoute = ({ children, roles }: { children: React.ReactNode; roles: UserRole[] }) => {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? <>{children}</> : <Navigate to="/" replace />;
};

const MANAGEMENT: UserRole[] = ['Manager', 'Admin'];
const FINANCE: UserRole[] = ['Accountant', 'Admin'];

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <GuestRoute><Login /></GuestRoute>
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <Root />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'my-vehicles', element: only(['Client'], <MyVehicles />) },
      { path: 'my-orders', element: only(['Client'], <MyOrders />) },
      { path: 'booking', element: only(['Client'], <BookingFlow />) },
      { path: 'manager/orders', element: only(MANAGEMENT, <ManagerOrders />) },
      { path: 'manager/parts', element: only(MANAGEMENT, <ManagerParts />) },
      { path: 'manager/services', element: only(MANAGEMENT, <ManagerServices />) },
      { path: 'manager/bays', element: only(MANAGEMENT, <ManagerBays />) },
      { path: 'orders/:id/print', element: only([...MANAGEMENT, 'Accountant'], <OrderPrint />) },
      { path: 'analytics', element: only(FINANCE, <Analytics />) },
      { path: 'finance', element: only(FINANCE, <Finance />) },
      { path: 'admin', element: only(['Admin'], <Admin />) },
      { path: 'admin/data-import', element: only(['Admin'], <DataImport />) },
      { path: 'profile', element: <Profile /> },
      { path: 'mechanic/workplace', element: only(['Mechanic'], <MechanicWorkplace />) },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
]);
