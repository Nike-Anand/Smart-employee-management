import React from 'react';
import { Link } from 'react-router-dom';
import { FiGithub, FiTwitter, FiLinkedin } from 'react-icons/fi';

const Footer = () => {
  return (
    <footer className="deskin-footer">
      <div className="footer-container">
        <div className="footer-brand-block">
          <span className="footer-brand">
            <span className="footer-mark">D</span>
            <span className="footer-logo">Desk.in</span>
          </span>
          <span className="footer-tagline">Your work. Your team. One smarter workspace.</span>
        </div>

        <nav className="footer-links" aria-label="Footer">
          <Link to="/" className="footer-link">Home</Link>
          <Link to="/about" className="footer-link">About</Link>
          <Link to="/contact" className="footer-link">Contact</Link>
          <Link to="/login" className="footer-link">Sign in</Link>
        </nav>

        <div className="footer-social">
          <a className="footer-icon-link" href="#github" aria-label="GitHub"><FiGithub /></a>
          <a className="footer-icon-link" href="#twitter" aria-label="Twitter"><FiTwitter /></a>
          <a className="footer-icon-link" href="#linkedin" aria-label="LinkedIn"><FiLinkedin /></a>
        </div>
      </div>
      <div className="footer-bottom">
        <span>&copy; 2026 Desk.in. All rights reserved.</span>
        <span>Built for Admins, HR, Managers &amp; Employees.</span>
      </div>
    </footer>
  );
};

export default Footer;
