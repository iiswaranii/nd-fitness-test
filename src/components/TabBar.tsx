import { NavLink, useNavigate } from 'react-router-dom';
import { guardedGo } from '../v2/guard';
import { Icon } from './Icon';
import { useStore } from '../lib/store';

/** Switching tabs replaces the page instead of adding to history, so Back never walks through old tabs.
 * Five places: Today · Feed · (big) Challenges · Log · Profile (results live in Profile). Admin tools open from Profile. */
export function TabBar() {
  const { newIds } = useStore();
  // Red count = new challenges the member hasn't looked at yet. Seeing them (or joining) clears it.
  const openCount = newIds.size;
  const nav = useNavigate();
  // Unsaved edits on the page? Ask before switching tabs.
  const onTab = (to: string) => (e: React.MouseEvent) => { e.preventDefault(); guardedGo(() => nav(to, { replace: true })); };
  const tab = (to: string, label: string, icon: string, end = false) => (
    <NavLink key={to} to={to} end={end} replace className="tab" onClick={onTab(to)}>
      <span className="tab-pill" aria-hidden="true"><Icon name={icon} /></span>
      <span className="tab-l">{label}</span>
    </NavLink>
  );
  return (
    <nav className="tabbar v-tabbar" style={{ ['--n' as string]: 5 }} aria-label="Main">
      {tab('/', 'Today', 'home', true)}
      {tab('/feed', 'Feed', 'heart')}
      <NavLink to="/challenges" replace className="tab v-center" onClick={onTab('/challenges')}>
        <span className="v-center-btn" aria-hidden="true"><Icon name="trophy" /></span>
        <span className="tab-l">Challenges</span>
        {openCount ? <span className="tab-badge" aria-label={`${openCount} new`}>{openCount}</span> : null}
      </NavLink>
      {tab('/log', 'Log', 'edit')}
      {tab('/profile', 'Profile', 'user')}
    </nav>
  );
}
