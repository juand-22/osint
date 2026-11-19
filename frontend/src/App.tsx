import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth } from './components/RouteGuards'
import { AuthProvider } from './context/AuthProvider'
import { PersonaPage } from './pages/PersonaPage'
import { ProfilePage } from './pages/ProfilePage'
import { SearchPage } from './pages/SearchPage'
import { SchoolSearchPage } from './pages/SchoolSearchPage'
import { SchoolDetailPage } from './pages/SchoolDetailPage'
import { SchoolSectionPage } from './pages/SchoolSectionPage'
import { SchoolTeachersPage } from './pages/SchoolTeachersPage'
import { StudentRecordPage } from './pages/StudentRecordPage'
import './styles/app.css'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/unidades-educativas" element={<SchoolSearchPage />} />
          <Route path="/unidades-educativas/:codigo" element={<SchoolDetailPage />} />
          <Route path="/unidades-educativas/:codigo/docentes" element={<SchoolTeachersPage />} />
          <Route path="/unidades-educativas/:codigo/paralelos/:paralelo" element={<SchoolSectionPage />} />

          <Route path="/persona/:cedula" element={<PersonaPage />} />
          <Route path="/persona/:cedula/colegio/:registro" element={<StudentRecordPage />} />

          <Route element={<RequireAuth />}>
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
