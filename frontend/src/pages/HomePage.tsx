import { useEffect, useState } from "react";
import { Link } from "react-router";
import { FiRefreshCw, FiTrash } from "react-icons/fi";
import "./HomePage.css";

import { getDashboards } from "../service/dashboardService";
import { deleteResource, getResources } from "../service/resourceService";
import { getConnections } from "../service/connectionService";
import { getTokenPayload } from "../service/token";
import { useInvalidate, useVersion } from "../context/RefreshContext";
import { formatRelative } from "../utils/date";
import type { DashboardListItem } from "../types/dashboards";
import type { Resource } from "../types/resources";
import IconButton from "../components/ui/button/IconButton";
import Button from "../components/ui/button/Button";

export default function HomePage() {
  const user = getTokenPayload();
  const userSub = user?.sub ?? null;
  const isAdmin = Boolean(user?.roles?.includes("admin"));

  const dashboardsVersion = useVersion("dashboards");
  const connectionsVersion = useVersion("connections");
  const resourcesVersion = useVersion("resources");
  const userVersion = useVersion("user");
  const invalidate = useInvalidate();

  const [dashboards, setDashboards] = useState<DashboardListItem[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [connectionsCount, setConnectionsCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(Boolean(user));
  const [loadError, setLoadError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!userSub) return;
    let cancelled = false;

    const load = async () => {
      try {
        const [dashData, resData, connData] = await Promise.all([
          getDashboards(),
          getResources(),
          isAdmin ? getConnections() : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setDashboards(dashData);
        setResources(resData);
        setConnectionsCount(connData ? connData.length : null);
        setLoadError(false);
      } catch (err) {
        if (cancelled) return;
        console.error("Error loading overview:", err);
        setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [dashboardsVersion, connectionsVersion, resourcesVersion, userVersion, tick, isAdmin, userSub]);

  const handleDeleteResource = async (resource: Resource) => {
    if (
      !window.confirm(
        `Delete resource "${resource.name}" (${resource.external_id}) and its metrics?`,
      )
    ) {
      return;
    }

    try {
      await deleteResource(resource.id);
      invalidate("resources");
    } catch (err) {
      console.error("Error deleting resource:", err);
    }
  };

  if (!user) {
    return (
      <div className="page home-page">
        <header className="page__header">
          <h1 className="page__title">Home</h1>
        </header>
        <p className="home-page__hint">Log in to view your dashboards and cloud resources.</p>
      </div>
    );
  }

  const runningCount = resources.filter((r) => r.status === "RUNNING").length;

  return (
    <div className="page home-page">
      <header className="page__header">
        <h1 className="page__title">Overview</h1>
        <IconButton
          title="Refresh overview"
          icon={<FiRefreshCw />}
          onClick={() => setTick((t) => t + 1)}
        />
      </header>

      {loading ? (
        <p className="page__message">Loading overview...</p>
      ) : loadError ? (
        <div className="page__message">
          <p>Could not load overview data.</p>
          <Button onClick={() => setTick((t) => t + 1)}>Try again</Button>
        </div>
      ) : (
        <>
          <section className="home-page__stats" aria-label="System summary">
            <div className="home-page__stat">
              <span className="home-page__stat-label">Dashboards</span>
              <span className="home-page__stat-value">{dashboards.length}</span>
            </div>

            <div className="home-page__stat">
              <span className="home-page__stat-label">Resources</span>
              <span className="home-page__stat-value">{resources.length}</span>
            </div>

            <div className="home-page__stat">
              <span className="home-page__stat-label">Running</span>
              <span className="home-page__stat-value home-page__stat-value--ok">
                {runningCount}
              </span>
            </div>

            {isAdmin && connectionsCount !== null && (
              <Link to="/connections" className="home-page__stat home-page__stat--link">
                <span className="home-page__stat-label">Connections</span>
                <span className="home-page__stat-value">{connectionsCount}</span>
              </Link>
            )}
          </section>

          {dashboards.length > 0 && (
            <section className="home-page__section">
              <h2 className="home-page__section-title">Dashboards</h2>
              <div className="home-page__dashboards">
                {dashboards.map((dashboard) => (
                  <Link
                    key={dashboard.id}
                    to={`/dashboards/${dashboard.id}`}
                    className="home-page__dashboard-chip"
                  >
                    {dashboard.title}
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="home-page__section">
            <h2 className="home-page__section-title">Cloud resources</h2>

            {resources.length === 0 ? (
              <div className="page__empty">
                <p>No cloud resources discovered yet.</p>
              </div>
            ) : (
              <div className="home-page__list">
                {resources.map((resource) => {
                  const providerKey = resource.provider_type.split(":")[0].toLowerCase();
                  const statusKey = resource.status.toLowerCase();
                  return (
                    <div key={resource.id} className="home-page__resource">
                      <div className="home-page__resource-info">
                        <div className="home-page__resource-heading">
                          <span className="home-page__resource-name">{resource.name}</span>
                          <span className="home-page__resource-id">{resource.external_id}</span>
                          <span
                            className={`home-page__badge home-page__status--${statusKey}`}
                          >
                            {resource.status}
                          </span>
                        </div>

                        <div className="home-page__resource-details">
                          <span
                            className={`home-page__badge home-page__provider--${providerKey}`}
                          >
                            {resource.provider_type}
                          </span>
                          {resource.region && <span>{resource.region}</span>}
                          <span>Last seen: {formatRelative(resource.last_seen_at)}</span>
                        </div>
                      </div>

                      {isAdmin && (
                        <IconButton
                          variant="danger"
                          title="Delete resource"
                          icon={<FiTrash />}
                          onClick={() => handleDeleteResource(resource)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
