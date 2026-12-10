import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import TabBar from './components/TabBar'
import { useAuth } from './lib/auth'
import { useSync } from './lib/useSync'
import ImportPlan from './screens/ImportPlan'
import Login from './screens/Login'
import Plan from './screens/Plan'
import Profile from './screens/Profile'
import Recipes, { RecipeDetail } from './screens/Recipes'
import Today from './screens/Today'

export default function App() {
  const { session, loading } = useAuth()
  useSync(session?.user.id)
  if (loading) return null
  if (!session) return <Login />

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/plano" element={<Plan />} />
        <Route path="/plano/importar" element={<ImportPlan />} />
        <Route path="/receitas" element={<Recipes />} />
        <Route path="/receitas/:id" element={<RecipeDetail />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <MainTabBar />
    </BrowserRouter>
  )
}

// Telas de detalhe ocupam a tela inteira; nas abas principais a barra fica fixa no rodapé
function MainTabBar() {
  const { pathname } = useLocation()
  return pathname === '/plano/importar' || pathname.startsWith('/receitas/') ? null : <TabBar />
}
