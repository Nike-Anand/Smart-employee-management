import React from 'react';
import { Link } from 'react-router-dom';
import { Container, Row, Col } from 'react-bootstrap';
import {
  FiClock, FiUsers, FiTrendingUp, FiUser, FiArrowRight, FiCheckCircle,
  FiBell, FiBarChart, FiCalendar, FiDollarSign, FiLayers, FiShield, FiZap
} from 'react-icons/fi';
import './Home.css';

const FEATURES = [
  {
    icon: FiClock,
    title: 'Time tracking',
    text: 'Clock in and out, see live sessions, and let every hour flow into attendance automatically.',
  },
  {
    icon: FiCalendar,
    title: 'Leave & holidays',
    text: 'Apply in seconds, watch approvals move, and never lose track of balances or company holidays.',
  },
  {
    icon: FiUsers,
    title: 'People & teams',
    text: 'One directory for employees, departments and groups — with roles and scopes that make sense.',
  },
  {
    icon: FiDollarSign,
    title: 'Payroll',
    text: 'Monthly runs, payslips and deductions generated from real attendance, ready to download.',
  },
  {
    icon: FiBarChart,
    title: 'Tasks & progress',
    text: 'Assign work, follow progress in real time and keep every team moving in the same direction.',
  },
  {
    icon: FiShield,
    title: 'Secure by default',
    text: 'Role-based access, audited actions and session protection baked into every screen.',
  },
];

const PORTALS = [
  { emoji: '🛠️', title: 'Admin', text: 'Full control of people, settings and the whole workspace.' },
  { emoji: '🧭', title: 'HR', text: 'Approvals, records and reporting without the spreadsheet chaos.' },
  { emoji: '📈', title: 'Manager', text: 'Your team’s tasks, attendance and leave at a glance.' },
  { emoji: '✨', title: 'Employee', text: 'Your time, payslips and requests — simple and self-serve.' },
];

const Home = () => {
  return (
    <div className="home-page">
      {/* Hero */}
      <section className="hero-section">
        <div className="hero-bg-shapes" aria-hidden="true">
          <div className="shape shape-1" />
          <div className="shape shape-2" />
          <div className="shape shape-3" />
        </div>

        <Container className="hero-container">
          <Row className="align-items-center g-5">
            <Col lg={6}>
              <span className="hero-badge">
                <FiZap size={14} /> Smart employee management
              </span>
              <h1 className="hero-title">
                Welcome to <span className="hero-grad">Desk.in</span>
              </h1>
              <p className="hero-subtitle">
                Your work. Your team. One smarter workspace.
              </p>
              <p className="hero-description">
                Track time, stay organized and understand productivity — all the everyday
                essentials of your workplace in one simple, secure place.
              </p>
              <div className="hero-actions">
                <Link to="/login" className="btn-get-started">
                  Get Started <FiArrowRight className="btn-arrow" />
                </Link>
                <a href="#features" className="btn-ghost">See what's inside</a>
              </div>
              <div className="hero-meta">
                <span className="hero-meta-dot" />
                Free for your team to try · No setup fee
              </div>
            </Col>

            <Col lg={6}>
              <div className="hero-visual">
                <div className="app-preview">
                  <div className="preview-top">
                    <span className="dot red" /><span className="dot amber" /><span className="dot green" />
                    <span className="preview-pill">desk.in / dashboard</span>
                  </div>
                  <div className="preview-body">
                    <div className="preview-row">
                      <div className="preview-stat">
                        <span className="preview-stat-value">86%</span>
                        <span className="preview-stat-label">Productivity</span>
                      </div>
                      <div className="preview-stat">
                        <span className="preview-stat-value">6h</span>
                        <span className="preview-stat-label">Focus time</span>
                      </div>
                      <div className="preview-stat">
                        <span className="preview-stat-value">12</span>
                        <span className="preview-stat-label">Tasks done</span>
                      </div>
                    </div>
                    <div className="preview-chart">
                      <span style={{ height: '45%' }} />
                      <span style={{ height: '70%' }} />
                      <span style={{ height: '55%' }} />
                      <span style={{ height: '85%' }} />
                      <span style={{ height: '65%' }} />
                      <span style={{ height: '95%' }} />
                      <span style={{ height: '75%' }} />
                    </div>
                    <div className="preview-foot">
                      <FiCheckCircle className="preview-foot-icon" />
                      <span>Attendance marked present · 09:02</span>
                    </div>
                  </div>
                </div>

                <div className="float-card float-card-1">
                  <FiUsers className="float-icon" />
                  <div><strong>Team update</strong><span>3 tasks completed</span></div>
                </div>
                <div className="float-card float-card-2">
                  <FiTrendingUp className="float-icon" />
                  <div><strong>+12% this week</strong><span>Team productivity</span></div>
                </div>
              </div>
            </Col>
          </Row>
        </Container>
      </section>

      {/* Feature strip */}
      <section className="feature-section" id="features">
        <Container>
          <div className="section-head">
            <span className="section-kicker">Everything in one place</span>
            <h2 className="section-title">Built for how your team actually works</h2>
            <p className="section-sub">
              One login, four role-based portals and every tool your workplace needs — without the tab-hopping.
            </p>
          </div>
          <Row className="g-4">
            {FEATURES.map((feature) => (
              <Col key={feature.title} md={6} lg={3}>
                <div className="feature-card">
                  <span className="feature-icon"><feature.icon /></span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </div>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      {/* Portals */}
      <section className="portal-section">
        <Container>
          <div className="section-head">
            <span className="section-kicker">Role-aware</span>
            <h2 className="section-title">One platform, four tailored portals</h2>
            <p className="section-sub">Everyone signs in to the same workspace and lands exactly where they need to be.</p>
          </div>
          <Row className="g-4 justify-content-center">
            {PORTALS.map((portal) => (
              <Col key={portal.title} sm={6} lg={3}>
                <div className="portal-card">
                  <span className="portal-emoji">{portal.emoji}</span>
                  <h3>{portal.title}</h3>
                  <p>{portal.text}</p>
                </div>
              </Col>
            ))}
          </Row>
        </Container>
      </section>

      {/* CTA */}
      <section className="cta-section">
        <Container>
          <div className="cta-panel">
            <div>
              <h2>Ready when you are</h2>
              <p>Sign in and explore the workspace — it takes less than a minute.</p>
            </div>
            <Link to="/login" className="btn-cta">
              Get Started <FiArrowRight />
            </Link>
          </div>
        </Container>
      </section>
    </div>
  );
};

export default Home;
