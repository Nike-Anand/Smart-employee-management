import React from 'react';
import { Link } from 'react-router-dom';
import { FiUsers, FiCheckCircle, FiHeart, FiArrowRight } from 'react-icons/fi';
import '../pages/PublicPages.css';

const About = () => {
  return (
    <div className="public-shell">
      <section className="public-hero">
        <span className="public-eyebrow">About Desk.in</span>
        <h1 className="public-title">A complete employee management platform</h1>
        <p className="public-subtitle">
          Desk.in simplifies HR and payroll operations — attendance, leave, holidays, payroll,
          and employee records, all in one place.
        </p>
      </section>

      <div className="public-wrap">
        <div className="public-card public-card-lead">
          <p>
            Built for Admins, HR, Managers, and Employees, Desk.in gives each role the right tools:
            full control for Admins, effortless management for HR, focused oversight for Managers, and
            easy self-service for employees to view attendance, apply for leave, and check their details
            anytime.
          </p>
          <p style={{ marginTop: '0.85rem' }}>
            No more spreadsheets or scattered records — everything stays organized, accurate, and just
            a click away.
          </p>
        </div>

        <div className="public-grid">
          <div className="public-card">
            <span className="public-icon"><FiUsers /></span>
            <h3>Who it's for</h3>
            <p>Teams of all sizes — from startups to large organizations. Perfect for Employees, HR teams, and Admins.</p>
          </div>
          <div className="public-card">
            <span className="public-icon green"><FiCheckCircle /></span>
            <h3>What it does</h3>
            <p>Track time, manage attendance, assign tasks, and gain insights — all in one simple, connected workspace.</p>
          </div>
          <div className="public-card">
            <span className="public-icon pink"><FiHeart /></span>
            <h3>Why Desk.in?</h3>
            <p>Your workspace should work for you. Desk.in brings everything together in a simple, secure, and smart way.</p>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '2rem' }}>
          <Link to="/login" className="btn-get-started">
            <span className="btn-text">Get started</span>
            <FiArrowRight className="btn-arrow" />
          </Link>
        </div>
      </div>
    </div>
  );
};

export default About;
