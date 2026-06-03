// Summary cards (total/completed/pending), analytics, task list
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIssues } from '../context/TaskContext';
import { getAllIssues, searchIssues, createIssue, updateIssue, deleteIssue, syncData, getStats, getCurrentUser } from '../services/api';
import IssueModal from '../components/TaskForm';

function DashboardPage() {
  const { items, stats, dispatch } = useIssues();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingIssue, setEditingIssue] = useState(null);
  const [syncResult, setSyncResult] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try { setCurrentUser(JSON.parse(storedUser)); } catch (e) { /* ignore */ }
    }
    // Also fetch from /auth/me for fresh data
    getCurrentUser().then(res => {
      if (res.data) {
        setCurrentUser(res.data);
        localStorage.setItem('user', JSON.stringify(res.data));
      }
    }).catch(() => {});
  }, []);

  const userRole = currentUser?.role || '';
  const isAdminOrManager = ['admin', 'manager'].includes(userRole);
  const isTester = userRole === 'tester';

  const fetchIssues = async () => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      const filters = {};
      if (filterStatus) filters.status = filterStatus;
      if (filterPriority) filters.priority = filterPriority;
      const res = await getAllIssues(filters);
      dispatch({ type: 'SET_ITEMS', payload: res.data || [] });
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
    }
  };

  const fetchStats = async () => {
    try {
      const res = await getStats();
      dispatch({ type: 'SET_STATS', payload: res.data || null });
    } catch (err) {
      console.error('Stats fetch error:', err);
    }
  };

  useEffect(() => {
    fetchIssues();
    if (isAdminOrManager) fetchStats();
  }, [filterStatus, filterPriority, isAdminOrManager]);

  const handleSearch = async () => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      if (searchQuery.trim()) {
        const res = await searchIssues(searchQuery);
        dispatch({ type: 'SET_ITEMS', payload: res.data || [] });
      } else {
        fetchIssues();
      }
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch();
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await syncData();
      setSyncResult(res);
      fetchIssues();
      if (isAdminOrManager) fetchStats();
    } catch (err) {
      setSyncResult({ success: false, message: err.response?.data?.message || err.message });
    } finally {
      setSyncing(false);
    }
  };

  const handleSave = async (formData) => {
    try {
      if (editingIssue) {
        const res = await updateIssue(editingIssue._id, formData);
        dispatch({ type: 'UPDATE_ITEM', payload: res.data });
      } else {
        const res = await createIssue(formData);
        dispatch({ type: 'ADD_ITEM', payload: res.data });
      }
      setShowModal(false);
      setEditingIssue(null);
      if (isAdminOrManager) fetchStats();
    } catch (err) {
      alert(err.response?.data?.message || 'Save failed');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this issue?')) return;
    try {
      await deleteIssue(id);
      dispatch({ type: 'DELETE_ITEM', payload: id });
      if (isAdminOrManager) fetchStats();
    } catch (err) {
      alert(err.response?.data?.message || 'Delete failed');
    }
  };

  const handleEdit = (issue) => {
    setEditingIssue(issue);
    setShowModal(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  return (
    <div>
      <div>
        <div>
          <h2>Issue Tracker Dashboard</h2>
          {currentUser && (
            <p>
              Logged in as: {currentUser.name} ({currentUser.role})
            </p>
          )}
        </div>
        <div>
          <button data-testid="sync-btn" onClick={handleSync} disabled={syncing}>
            {syncing ? 'Syncing...' : 'Sync Data'}
          </button>
          <button onClick={handleLogout}>Logout</button>
        </div>
      </div>

      {syncResult && (
        <div>
          {syncResult.success
            ? `Sync complete - Fetched: ${syncResult.data?.totalFetched}, Inserted: ${syncResult.data?.inserted}, Duplicates: ${syncResult.data?.duplicates}, Rejected: ${syncResult.data?.rejected}`
            : `Sync failed: ${syncResult.message}`
          }
        </div>
      )}

      {stats && isAdminOrManager && (
        <div>
          <div><div>{stats.totalIssues || 0}</div><div>Total Issues</div></div>
          <div><div>{stats.byStatus?.open || 0}</div><div>Open</div></div>
          <div><div>{stats.byStatus?.['in-progress'] || 0}</div><div>In Progress</div></div>
          <div><div>{stats.byStatus?.testing || 0}</div><div>Testing</div></div>
          <div><div>{stats.byStatus?.resolved || 0}</div><div>Resolved</div></div>
          <div><div>{stats.byStatus?.closed || 0}</div><div>Closed</div></div>
          <div><div>{stats.totalProjects || 0}</div><div>Projects</div></div>
          <div><div>{stats.totalUsers || 0}</div><div>Users</div></div>
        </div>
      )}

      <div>
        <input
          data-testid="search-input"
          type="text"
          placeholder="Search issues..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
        <button onClick={handleSearch}>Search</button>

        <select
          data-testid="filter-status"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">All Status</option>
          <option value="open">Open</option>
          <option value="in-progress">In Progress</option>
          <option value="testing">Testing</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>

        <select
          data-testid="filter-priority"
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
        >
          <option value="">All Priority</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>

        {(isAdminOrManager || isTester) && (
          <button
            data-testid="add-task-btn"
            onClick={() => { setEditingIssue(null); setShowModal(true); }}
          >
            + Add Issue
          </button>
        )}
      </div>

      <div>
        {items.length === 0 && <p>No issues found.</p>}
        {items.map((issue) => (
          <div key={issue._id}>
            <div>
              <div>
                <div>{issue.title}</div>
                <div>
                  {issue.issueId} | Project: {issue.projectId}
                  {issue.assignedTo && ` | Assigned: ${issue.assignedTo}`}
                </div>
                <div>
                  <span>{issue.status}</span>
                  <span>{issue.priority}</span>
                  <span>{issue.severity}</span>
                </div>
              </div>
              <div>
                <button
                  data-testid="edit-task-btn"
                  onClick={() => handleEdit(issue)}
                >
                  Edit
                </button>
                {isAdminOrManager && (
                  <button
                    data-testid="delete-task-btn"
                    onClick={() => handleDelete(issue._id)}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <IssueModal
          issue={editingIssue}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditingIssue(null); }}
        />
      )}
    </div>
  );
}

export default DashboardPage;
