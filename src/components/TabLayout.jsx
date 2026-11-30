import { Outlet } from 'react-router-dom'
import TabBar from './TabBar.jsx'
import './TabLayout.css'

// The two browse screens (Inspire, Recipes) with the bottom tab bar.
export default function TabLayout() {
  return (
    <div className="tab-layout">
      <Outlet />
      <TabBar />
    </div>
  )
}
