import * as React from 'react';
import logoImage from 'figma:asset/9688eda6d1cdd256441499d1a4ef7514a0dd3a3f.png';
import { projectId, publicAnonKey } from './utils/supabase/info';
import TestConnection from './test-connection';

const { useState, useEffect } = React;

// Hilfsfunktion zur Admin-Erkennung
function isAdmin(user) {
  if (!user || !user.email) return false;
  return user.email === 'admin@eeloy.com' || user.email === 'aps@eeloy.com';
}

// Hilfsfunktion um geteilte Kampagnen-Details aus Anfrage zu extrahieren
function extractSharedCampaignInfo(anfrage) {
  if (!anfrage || anfrage.kampagnenModus !== 'geteilt') {
    return null;
  }

  // Versuche Details aus verschiedenen möglichen Datenstrukturen zu extrahieren
  if (anfrage.sharedCampaignDetails) {
    // Vollständige Details verfügbar
    return anfrage.sharedCampaignDetails;
  } else if (anfrage.selectedSharedFilter) {
    // Nur ID verfügbar - zeige Platzhalter an
    // Die echten Details werden automatisch in AnfrageDetailPage geladen
    return {
      id: anfrage.selectedSharedFilter,
      titel: 'Geteilte Kampagne',
      marken: ['Wird geladen...'],
      alter: ['Wird geladen...'],
      kundentyp: 'Wird geladen...',
      regionen: ['Wird geladen...'],
      kontakte: 0,
      teilnehmerAnzahl: 1,
      ersparnis: 0,
      isLoading: true
    };
  }

  return null;
}

function App() {
  // Check localStorage for existing login on app start - improved version
  var savedLoginStatus = false;
  var savedUser = null;
  
  // Check if we're in browser environment and localStorage is available
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      var loginData = localStorage.getItem('eeloy_login_status');
      var userData = localStorage.getItem('eeloy_current_user');
      
      console.log('localStorage check:', { loginData, userData }); // Debug log
      
      if (loginData === 'true' && userData) {
        try {
          savedUser = JSON.parse(userData);
          // Validate that saved user has required fields
          if (savedUser && savedUser.email && savedUser.id) {
            savedLoginStatus = true;
            console.log('Successfully restored user session:', savedUser); // Debug log
          } else {
            console.log('Invalid saved user data, clearing localStorage');
            localStorage.removeItem('eeloy_login_status');
            localStorage.removeItem('eeloy_current_user');
            savedUser = null;
          }
        } catch (parseError) {
          console.log('Error parsing saved user data, clearing localStorage');
          localStorage.removeItem('eeloy_login_status');
          localStorage.removeItem('eeloy_current_user');
        }
      }
    } catch (e) {
      console.log('localStorage access failed:', e);
      savedLoginStatus = false;
      savedUser = null;
    }
  }

  const [isLoggedIn, setIsLoggedIn] = useState(savedLoginStatus);
  const [page, setPage] = useState(savedUser && isAdmin(savedUser) ? 'kampagnen-admin' : 'dashboard');
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authError, setAuthError] = useState('');
  const [currentUser, setCurrentUser] = useState(savedUser);
  const [selectedAnfrageDetail, setSelectedAnfrageDetail] = useState(null);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    
    // Demo-Accounts für Entwicklung (nur für demo@ und admin@, NICHT für aps@)
    var userData = null;
    if (email === 'demo@eeloy.com' && password === 'demo123') {
      userData = { id: 'demo-user', name: 'Demo User', email: email, access_token: 'demo-token' };
    } else if (email === 'admin@eeloy.com' && password === 'admin123') {
      userData = { id: 'admin-user', name: 'Admin User', email: email, access_token: 'admin-token' };
    }
    
    if (userData) {
      setIsLoggedIn(true);
      setCurrentUser(userData);
      setEmail('');
      setPassword('');
      setAuthError('');
      
      // Setze Standardseite basierend auf User-Typ
      if (isAdmin(userData)) {
        setPage('kampagnen-admin');
      }
      
      // Save login status to localStorage
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          localStorage.setItem('eeloy_login_status', 'true');
          localStorage.setItem('eeloy_current_user', JSON.stringify(userData));
          console.log('Successfully saved user session to localStorage:', userData);
        } catch (e) {
          console.log('Could not save to localStorage:', e);
        }
      }
      return;
    }

    // Echter Login über Supabase für registrierte User (inkl. aps@eeloy.com)
    try {
      // Import the createClient function - use singleton pattern
      const { createClient } = await import('./utils/supabase/client');
      const supabase = createClient();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email,
        password: password
      });

      if (!error && data?.session && data?.user) {
        var userData = {
          id: data.user.id,
          name: data.user.user_metadata?.name || data.user.email.split('@')[0],
          email: data.user.email,
          access_token: data.session.access_token
        };
        
        setIsLoggedIn(true);
        setCurrentUser(userData);
        setEmail('');
        setPassword('');
        setName('');
        setAuthError('');
        
        // Setze Standardseite basierend auf User-Typ
        if (isAdmin(userData)) {
          setPage('kampagnen-admin');
        }
        
        // Save login status to localStorage
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            localStorage.setItem('eeloy_login_status', 'true');
            localStorage.setItem('eeloy_current_user', JSON.stringify(userData));
            console.log('Successfully saved user session to localStorage:', userData);
          } catch (e) {
            console.log('Could not save to localStorage:', e);
          }
        }
      } else {
        // Spezialbehandlung für aps@eeloy.com - versuche Admin-User zu erstellen
        if (email === 'aps@eeloy.com' && password === 'admin123') {
          console.log('Versuche Admin-User aps@eeloy.com zu erstellen...');
          
          try {
            // Clear any existing sessions first to avoid conflicts
            await supabase.auth.signOut();
            
            // Rufe den init-admin Endpunkt auf
            const adminResponse = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/init-admin`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${publicAnonKey}`
              },
              body: JSON.stringify({})
            });

            const adminResult = await adminResponse.json();
            console.log('Admin-User Erstellung Ergebnis:', adminResult);

            if (adminResponse.ok && adminResult.success) {
              // Admin-User wurde erfolgreich erstellt, versuche erneut den Login
              console.log('Admin-User erfolgreich erstellt, versuche erneut Login...');
              
              // Wait a bit before retry to avoid race conditions
              await new Promise(resolve => setTimeout(resolve, 500));
              
              const { data: retryData, error: retryError } = await supabase.auth.signInWithPassword({
                email: email,
                password: password
              });

              if (!retryError && retryData?.session && retryData?.user) {
                var userData = {
                  id: retryData.user.id,
                  name: retryData.user.user_metadata?.name || 'Admin APS',
                  email: retryData.user.email,
                  access_token: retryData.session.access_token
                };
                
                setIsLoggedIn(true);
                setCurrentUser(userData);
                setEmail('');
                setPassword('');
                setName('');
                setAuthError('');
                
                // Setze Standardseite basierend auf User-Typ
                if (isAdmin(userData)) {
                  setPage('kampagnen-admin');
                }
                
                // Save login status to localStorage
                if (typeof window !== 'undefined' && window.localStorage) {
                  try {
                    localStorage.setItem('eeloy_login_status', 'true');
                    localStorage.setItem('eeloy_current_user', JSON.stringify(userData));
                    console.log('Successfully saved admin user session to localStorage:', userData);
                  } catch (e) {
                    console.log('Could not save to localStorage:', e);
                  }
                }
                
                // Erfolgreiche Admin-Login Nachricht
                console.log('✅ Admin-User aps@eeloy.com erfolgreich angemeldet!');
                return;
              } else {
                console.error('Login nach Admin-Erstellung fehlgeschlagen:', retryError);
                setAuthError('Admin-User wurde erstellt, aber Login fehlgeschlagen. Versuchen Sie es erneut.');
              }
            } else {
              console.error('Admin-User Erstellung fehlgeschlagen:', adminResult);
              setAuthError('Fehler beim Erstellen des Admin-Users: ' + (adminResult.error || 'Unbekannter Fehler'));
            }
          } catch (adminError) {
            console.error('Netzwerkfehler beim Erstellen des Admin-Users:', adminError);
            setAuthError('Netzwerkfehler beim Erstellen des Admin-Users.');
          }
        } else {
          setAuthError(error?.message || 'Ungültige E-Mail oder Passwort');
        }
      }
    } catch (error) {
      console.error('Login Netzwerkfehler:', error);
      setAuthError('Netzwerkfehler beim Login. Bitte versuchen Sie es erneut.');
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (password.length < 6) {
      setAuthError('Passwort muss mindestens 6 Zeichen haben');
      return;
    }

    try {
      // Registrierung über Supabase Backend
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({
          email: email,
          password: password,
          name: name || email.split('@')[0] // Verwende eingegebenen Namen oder E-Mail als Fallback
        })
      });

      const result = await response.json();

      if (response.ok && result.user) {
        console.log('User erfolgreich in Supabase erstellt:', result.user);
        
        // Nach erfolgreicher Registrierung automatisch einloggen mit echtem Supabase Client
        try {
          // Wait a bit to ensure user creation is complete
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          const { createClient } = await import('./utils/supabase/client');
          const supabase = createClient();

          const { data, error } = await supabase.auth.signInWithPassword({
            email: email,
            password: password
          });

          if (!error && data?.session && data?.user) {
            var userData = {
              id: data.user.id,
              name: data.user.user_metadata?.name || result.user.name || email.split('@')[0],
              email: data.user.email,
              access_token: data.session.access_token
            };
            
            setIsLoggedIn(true);
            setCurrentUser(userData);
            setEmail('');
            setPassword('');
            setName('');
            setAuthError('');
            
            // Setze Standardseite basierend auf User-Typ
            if (isAdmin(userData)) {
              setPage('anfragen');
            }
            
            // Save login status to localStorage
            if (typeof window !== 'undefined' && window.localStorage) {
              try {
                localStorage.setItem('eeloy_login_status', 'true');
                localStorage.setItem('eeloy_current_user', JSON.stringify(userData));
                console.log('Successfully saved registered user session:', userData);
              } catch (e) {
                console.log('Could not save to localStorage:', e);
              }
            }
          } else {
            console.error('Login nach Registrierung fehlgeschlagen:', error);
            setAuthError('Registrierung erfolgreich! Sie können sich jetzt mit Ihren Zugangsdaten anmelden.');
            setAuthMode('login'); // Switch to login mode
          }
        } catch (loginError) {
          console.error('Login nach Registrierung fehlgeschlagen:', loginError);
          setAuthError('Registrierung erfolgreich! Sie können sich jetzt mit Ihren Zugangsdaten anmelden.');
          setAuthMode('login'); // Switch to login mode
        }
      } else {
        console.error('Registrierung fehlgeschlagen:', result);
        setAuthError(result.error || 'Registrierung fehlgeschlagen');
      }
    } catch (error) {
      console.error('Registrierung Netzwerkfehler:', error);
      setAuthError('Netzwerkfehler bei der Registrierung. Bitte versuchen Sie es erneut.');
    }
  };

  if (!isLoggedIn) {
    return (
      <div style={{ height: '100vh', display: 'flex', fontFamily: 'system-ui' }}>
        <div style={{
          flex: 1,
          backgroundColor: 'white',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '40px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '40px' }}>
            <img 
              src={logoImage}
              alt="EELOY Logo"
              style={{ width: '32px', height: '32px', marginRight: '12px' }}
            />
            <span style={{ fontSize: '20px', fontWeight: '600', color: '#111827' }}>EELOY</span>
          </div>

          <div style={{ marginBottom: '32px', textAlign: 'center' }}>
            <h2 style={{ fontSize: '24px', fontWeight: '600', color: '#111827', marginBottom: '8px' }}>
              {authMode === 'login' ? 'Anmelden' : 'Konto erstellen'}
            </h2>
            <p style={{ fontSize: '16px', color: '#6b7280', margin: 0 }}>
              {authMode === 'login' ? 'Melden Sie sich in Ihrem Konto an' : 'Beginnen Sie Ihre Reise mit uns'}
            </p>
          </div>
          
          <form 
            onSubmit={authMode === 'login' ? handleLogin : handleRegister}
            style={{ width: '100%', maxWidth: '384px' }}
          >
            {authMode === 'register' && (
              <div style={{ marginBottom: '24px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                  Name
                </label>
                <input
                  type="text"
                  value={name}
                  placeholder="Ihr vollständiger Name"
                  onChange={(e) => setName(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '16px',
                    outline: 'none'
                  }}
                />
              </div>
            )}
            
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                E-Mail
              </label>
              <input
                type="email"
                value={email}
                placeholder="beispiel@domain.com"
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  fontSize: '16px',
                  outline: 'none'
                }}
                required
              />
            </div>
            
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '500', color: '#374151' }}>
                Passwort
              </label>
              <input
                type="password"
                value={password}
                placeholder={authMode === 'register' ? 'Mindestens 6 Zeichen' : 'Passwort'}
                onChange={(e) => setPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  fontSize: '16px',
                  outline: 'none'
                }}
                required
              />
            </div>

            {authError && (
              <div style={{
                backgroundColor: '#fef2f2',
                borderLeft: '4px solid #ef4444',
                padding: '12px 16px',
                borderRadius: '6px',
                marginBottom: '24px'
              }}>
                <p style={{ fontSize: '14px', color: '#dc2626', margin: 0 }}>
                  {authError}
                </p>
              </div>
            )}

            <button
              type="submit"
              style={{
                width: '100%',
                padding: '12px 24px',
                backgroundColor: '#3b82f6',
                color: 'white',
                borderRadius: '8px',
                fontSize: '16px',
                fontWeight: '600',
                marginBottom: '24px',
                transition: 'all 0.2s ease',
                cursor: 'pointer'
              }}
              onMouseEnter={function(e) {
                e.currentTarget.style.backgroundColor = '#2563eb';
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.3)';
              }}
              onMouseLeave={function(e) {
                e.currentTarget.style.backgroundColor = '#3b82f6';
                e.currentTarget.style.transform = 'translateY(0px)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              {authMode === 'login' ? 'Anmelden' : 'Konto erstellen'}
            </button>
          </form>

          <div style={{ fontSize: '14px', color: '#6b7280', textAlign: 'center', width: '100%', maxWidth: '384px' }}>
            {authMode === 'login' ? 'Haben Sie noch kein Konto? ' : 'Bereits registriert? '}
            <button
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setAuthError('');
                setEmail('');
                setPassword('');
                setName('');
              }}
              style={{ 
                background: 'none', 
                color: '#3b82f6', 
                fontSize: '14px', 
                fontWeight: '600',
                transition: 'all 0.2s ease',
                cursor: 'pointer'
              }}
              onMouseEnter={function(e) {
                e.currentTarget.style.color = '#2563eb';
                e.currentTarget.style.textDecoration = 'underline';
                e.currentTarget.style.opacity = '0.95';
              }}
              onMouseLeave={function(e) {
                e.currentTarget.style.color = '#3b82f6';
                e.currentTarget.style.textDecoration = 'none';
                e.currentTarget.style.opacity = '1';
              }}
            >
              {authMode === 'login' ? 'Registrieren' : 'Anmelden'}
            </button>
          </div>

          <div style={{
            marginTop: '32px',
            padding: '16px',
            backgroundColor: '#f8fafc',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            width: '100%',
            maxWidth: '384px'
          }}>
            <p style={{ fontSize: '12px', color: '#64748b', marginBottom: '8px', fontWeight: '500' }}>
              Demo-Accounts:
            </p>
            <p style={{ fontSize: '11px', color: '#64748b', margin: 0 }}>
              demo@eeloy.com / demo123 (Demo-User)
            </p>
            <p style={{ fontSize: '11px', color: '#64748b', margin: 0 }}>
              admin@eeloy.com / admin123 (Demo-Admin)
            </p>
          </div>
        </div>

        <div style={{
          flex: 1,
          background: 'radial-gradient(circle at 30% 20%, #22d3ee 0%, #0ea5e9 25%, #3b82f6 50%, #1e40af 75%, #1e3a8a 100%)'
        }}>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'system-ui' }}>
      <div style={{
        width: page === 'kampagne-buchen' ? '80px' : '250px',
        background: 'white',
        borderRight: '1px solid #e5e7eb',
        padding: page === 'kampagne-buchen' ? '20px 12px' : '20px',
        overflow: 'hidden',
        transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1), padding 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          marginBottom: '30px',
          justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
        }}>
          <img 
            src={logoImage}
            alt="EELOY Logo"
            style={{ 
              width: '32px', 
              height: '32px', 
              marginRight: page === 'kampagne-buchen' ? '0' : '12px',
              transition: 'margin-right 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
            }}
          />
          {page !== 'kampagne-buchen' && (
            <h2 style={{ 
              fontSize: '24px', 
              fontWeight: '700', 
              margin: 0,
              opacity: page === 'kampagne-buchen' ? 0 : 1,
              transition: 'opacity 0.2s ease-in-out'
            }}>EELOY</h2>
          )}
        </div>
        
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* Admin-Ansicht: Kampagnen, Anfragen und Geteilte Kampagnen */}
          {isAdmin(currentUser) ? (
            <>
              <button
                onClick={() => setPage('kampagnen-admin')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'kampagnen-admin' ? '#f3f4f6' : 'transparent',
                  color: page === 'kampagnen-admin' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'kampagnen-admin') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'kampagnen-admin') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Kampagnen' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M14 2H6C5.46957 2 4.96086 2.21071 4.58579 2.58579C4.21071 2.96086 4 3.46957 4 4V20C4 20.5304 4.21071 21.0391 4.58579 21.4142C4.96086 21.7893 5.46957 22 6 22H18C18.5304 22 19.0391 21.7893 19.4142 21.4142C19.7893 21.0391 20 20.5304 20 20V8L14 2Z" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M14 2V8H20" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M16 13H8" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M16 17H8" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M10 9H9H8" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Kampagnen
                  </span>
                )}
              </button>
              <button
                onClick={() => setPage('anfragen')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'anfragen' ? '#f3f4f6' : 'transparent',
                  color: page === 'anfragen' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'anfragen') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'anfragen') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Anfragen' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M9 12L11 14L15 10" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Anfragen
                  </span>
                )}
              </button>
              <button
                onClick={() => setPage('geteilte-kampagnen')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'geteilte-kampagnen' ? '#f3f4f6' : 'transparent',
                  color: page === 'geteilte-kampagnen' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'geteilte-kampagnen') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'geteilte-kampagnen') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Geteilte Zielgruppen' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M17 21V19C17 17.9391 16.5786 16.9217 15.8284 16.1716C15.0783 15.4214 14.0609 15 13 15H5C3.93913 15 2.92172 15.4214 2.17157 16.1716C1.42143 16.9217 1 17.9391 1 19V21" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M9 11C11.2091 11 13 9.20914 13 7C13 4.79086 11.2091 3 9 3C6.79086 3 5 4.79086 5 7C5 9.20914 6.79086 11 9 11Z" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M23 21V19C22.9993 18.1137 22.7044 17.2528 22.1614 16.5523C21.6184 15.8519 20.8581 15.3516 20 15.13" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M16 3.13C16.8604 3.35031 17.623 3.85071 18.1676 4.55232C18.7122 5.25392 19.0078 6.11683 19.0078 7.005C19.0078 7.89317 18.7122 8.75608 18.1676 9.45768C17.623 10.1593 16.8604 10.6597 16 10.88" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Geteilte Zielgruppen
                  </span>
                )}
              </button>
            </>
          ) : (
            /* User-Ansicht: Vollständige Navigation */
            <>
              <button
                onClick={() => setPage('dashboard')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'dashboard' ? '#f3f4f6' : 'transparent',
                  color: page === 'dashboard' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'dashboard') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'dashboard') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Dashboard' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3 12L5 10L12 3L19 10L21 12" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M5 12V19C5 19.5304 5.21071 20.0391 5.58579 20.4142C5.96086 20.7893 6.46957 21 7 21H17C17.5304 21 18.0391 20.7893 18.4142 20.4142C18.7893 20.0391 19 19.5304 19 19V12" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M9 16H15" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Dashboard
                  </span>
                )}
              </button>
              <button
                onClick={() => setPage('neue-kampagne')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'neue-kampagne' || page === 'kampagne-buchen' ? '#f3f4f6' : 'transparent',
                  color: page === 'neue-kampagne' || page === 'kampagne-buchen' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'neue-kampagne' && page !== 'kampagne-buchen') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'neue-kampagne' && page !== 'kampagne-buchen') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Neue Kampagne buchen' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 5V19" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M5 12H19" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Neue Kampagne buchen
                  </span>
                )}
              </button>
              <button
                onClick={() => setPage('anfragen')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'anfragen' ? '#f3f4f6' : 'transparent',
                  color: page === 'anfragen' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'anfragen') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'anfragen') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Anfragen' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M9 12L11 14L15 10" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12 C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Anfragen
                  </span>
                )}
              </button>
              <button
                onClick={() => setPage('reporting')}
                style={{
                  padding: '12px',
                  textAlign: 'left',
                  borderRadius: '6px',
                  background: page === 'reporting' ? '#f3f4f6' : 'transparent',
                  color: page === 'reporting' ? '#111827' : '#6b7280',
                  fontSize: '14px',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  gap: page === 'kampagne-buchen' ? '0' : '12px',
                  justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
                }}
                onMouseEnter={function(e) {
                  if (page !== 'reporting') {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.color = '#111827';
                  }
                }}
                onMouseLeave={function(e) {
                  if (page !== 'reporting') {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#6b7280';
                  }
                }}
                title={page === 'kampagne-buchen' ? 'Reporting' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3 3V18C3 19.1046 3.89543 20 5 20H21" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M7 14L12 9L16 13L21 8" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M17 8H21V12" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                {page !== 'kampagne-buchen' && (
                  <span style={{
                    opacity: page === 'kampagne-buchen' ? 0 : 1,
                    transition: 'opacity 0.2s ease-in-out'
                  }}>
                    Reporting
                  </span>
                )}
              </button>
            </>
          )}
        </nav>

        <div style={{ 
          paddingTop: '20px', 
          borderTop: '1px solid #e5e7eb', 
          marginTop: '20px',
          display: 'flex',
          justifyContent: page === 'kampagne-buchen' ? 'center' : 'flex-start'
        }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: page === 'kampagne-buchen' ? '0' : '8px', 
            marginBottom: '12px' 
          }}>
            <div style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: '#111827',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
              fontWeight: '600'
            }} title={page === 'kampagne-buchen' ? currentUser?.name : ''}>
              {currentUser?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            {page !== 'kampagne-buchen' && (
              <span style={{ 
                fontSize: '12px', 
                color: '#6b7280',
                opacity: page === 'kampagne-buchen' ? 0 : 1,
                transition: 'opacity 0.2s ease-in-out'
              }}>
                {currentUser?.name}
              </span>
            )}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{
          background: 'white',
          borderBottom: '1px solid #e5e7eb',
          padding: '12px 30px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <h1 style={{ fontSize: '20px', color: '#111827', fontWeight: '600' }}>
            {page === 'dashboard' && 'Dashboard Übersicht'}
            {page === 'neue-kampagne' && 'Neue Kampagne buchen'}
            {page === 'kampagne-buchen' && (function() {
              var campaigns = [
                { id: 1, title: 'PRND 01/26' },
                { id: 2, title: 'PRND 03/26' },
                { id: 3, title: 'PRND 05/26' },
                { id: 4, title: 'PRND 07/26' },
                { id: 5, title: 'PRND 09/26' },
                { id: 6, title: 'PRND 11/26' }
              ];
              var selectedCampaign = campaigns.find(function(c) { return c.id === selectedCampaignId; });
              return selectedCampaign ? selectedCampaign.title + ' - Kampagne buchen' : 'Kampagne buchen';
            })()}
            {page === 'danke' && 'Vielen Dank für Ihre Anfrage'}
            {page === 'anfragen' && (isAdmin(currentUser) ? 'Alle Anfragen (Admin)' : 'Meine Anfragen')}
            {page === 'anfrage-detail' && 'Anfrage Details (Admin)'}
            {page === 'kampagnen-admin' && 'Kampagnen Übersicht (Admin)'}
            {page === 'geteilte-kampagnen' && 'Geteilte Kampagnen (Admin)'}
            {page === 'reporting' && 'Reporting'}
          </h1>
          
          <button
            onClick={async () => {
              try {
                // Clear Supabase session if user is not a demo user
                if (currentUser && !currentUser.id.includes('demo') && !currentUser.id.includes('admin-user')) {
                  const { createClient } = await import('./utils/supabase/client');
                  const supabase = createClient();
                  await supabase.auth.signOut();
                  console.log('Cleared Supabase session');
                }
              } catch (error) {
                console.log('Error clearing Supabase session:', error);
              }
              
              setIsLoggedIn(false);
              setCurrentUser(null);
              setPage('dashboard'); // Wird nach Logout automatisch korrekt gesetzt
              setAuthMode('login'); // Immer zur Anmelde-Seite nach Logout
              
              // Clear login status from localStorage - improved version
              if (typeof window !== 'undefined' && window.localStorage) {
                try {
                  localStorage.removeItem('eeloy_login_status');
                  localStorage.removeItem('eeloy_current_user');
                  console.log('Successfully cleared user session from localStorage'); // Debug log
                } catch (e) {
                  console.log('Could not clear localStorage:', e);
                }
              }
            }}
            style={{
              padding: '8px 16px',
              fontSize: '12px',
              color: '#6b7280',
              border: '1px solid #d1d5db',
              borderRadius: '6px',
              backgroundColor: 'white',
              transition: 'all 0.2s ease',
              cursor: 'pointer'
            }}
            onMouseEnter={function(e) {
              e.currentTarget.style.backgroundColor = '#f9fafb';
              e.currentTarget.style.borderColor = '#9ca3af';
              e.currentTarget.style.color = '#374151';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
              e.currentTarget.style.opacity = '0.95';
            }}
            onMouseLeave={function(e) {
              e.currentTarget.style.backgroundColor = 'white';
              e.currentTarget.style.borderColor = '#d1d5db';
              e.currentTarget.style.color = '#6b7280';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.opacity = '1';
            }}
          >
            Logout
          </button>
        </div>

        <div style={{ flex: 1, padding: '30px', background: '#f9fafb' }}>
          {page === 'dashboard' && <DashboardPage setPage={setPage} />}
          {page === 'neue-kampagne' && <NeuKampagnePage setPage={setPage} setSelectedCampaignId={setSelectedCampaignId} />}
          {page === 'kampagne-buchen' && <KampagneBuchenPage selectedCampaignId={selectedCampaignId} setPage={setPage} currentUser={currentUser} />}
          {page === 'danke' && <DankePage setPage={setPage} />}
          {page === 'anfragen' && <AnfragenPage currentUser={currentUser} setPage={setPage} setSelectedAnfrageDetail={setSelectedAnfrageDetail} />}
          {page === 'anfrage-detail' && <AnfrageDetailPage currentUser={currentUser} setPage={setPage} selectedAnfrage={selectedAnfrageDetail} setSelectedAnfrageDetail={setSelectedAnfrageDetail} />}
          {page === 'kampagnen-admin' && <KampagnenAdminPage currentUser={currentUser} setPage={setPage} />}
          {page === 'geteilte-kampagnen' && <GeteilteKampagnenPage currentUser={currentUser} setPage={setPage} />}
          {page === 'reporting' && <ReportingPage />}
          {page === 'test-connection' && <TestConnection />}
        </div>
      </div>
    </div>
  );
}

function DashboardPage({ setPage }) {
  const [statusFilter, setStatusFilter] = useState('alle');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Beispiel-Kampagnendaten mit PRND Format und aktuellen Status (September 2025)
  // Realistische kumulative Performance über alle Kampagnen hinweg
  var allCampaigns = [
    {
      id: 1,
      name: 'PRND 12/24',
      status: 'beendet',
      exposedUsers: '285.540',
      qrScans: '9.251',
      revenue: '€76.040',
      conversionRate: '3,24%',
      sendDate: '15.12.24'
    },
    {
      id: 2,
      name: 'PRND 03/25',
      status: 'beendet',
      exposedUsers: '198.890',
      qrScans: '5.988',
      revenue: '€47.830',
      conversionRate: '3,01%',
      sendDate: '20.03.25'
    },
    {
      id: 3,
      name: 'PRND 11/24',
      status: 'beendet',
      exposedUsers: '312.450',
      qrScans: '12.002',
      revenue: '€86.490',
      conversionRate: '3,84%',
      sendDate: '29.11.24'
    },
    {
      id: 4,
      name: 'PRND 07/24',
      status: 'beendet',
      exposedUsers: '267.680',
      qrScans: '9.797',
      revenue: '€70.540',
      conversionRate: '3,66%',
      sendDate: '15.07.24'
    },
    {
      id: 5,
      name: 'PRND 09/25',
      status: 'aktiv',
      exposedUsers: '156.340',
      qrScans: '5.706',
      revenue: '€32.290',
      conversionRate: '3,65%',
      sendDate: '10.09.25'
    },
    {
      id: 6,
      name: 'PRND 10/25',
      status: 'geplant',
      exposedUsers: '89.100',
      qrScans: '3.119',
      revenue: '€21.580',
      conversionRate: '3,50%',
      sendDate: '15.10.25'
    }
  ];

  // Filter anwenden
  var filteredCampaigns = allCampaigns.filter(function(campaign) {
    // Status-Filter
    if (statusFilter !== 'alle' && campaign.status !== statusFilter) {
      return false;
    }
    
    // Suchfilter
    if (searchQuery !== '' && campaign.name.toLowerCase().indexOf(searchQuery.toLowerCase()) === -1) {
      return false;
    }
    
    // Datumsfilter
    if (startDate !== '' || endDate !== '') {
      var dateParts = campaign.sendDate.split('.');
      var dateStr = '20' + dateParts[2] + '-' + dateParts[1] + '-' + dateParts[0];
      var campaignDate = new Date(dateStr);
      
      if (startDate !== '' && endDate !== '') {
        var filterStart = new Date(startDate);
        var filterEnd = new Date(endDate);
        return campaignDate >= filterStart && campaignDate <= filterEnd;
      } else if (startDate !== '') {
        return campaignDate >= new Date(startDate);
      } else if (endDate !== '') {
        return campaignDate <= new Date(endDate);
      }
    }
    
    return true;
  });

  // KPI-Berechnungen für aktuellen Zeitraum
  var currentPeriodKPIs = calculateKPIs(filteredCampaigns);
  
  // Vergleichszeitraum berechnen (gleiche Zeitspanne, aber früher)
  var comparisonKPIs = { exposedUsers: 0, qrScans: 0, revenue: 0, conversionRate: 0 };
  if (startDate !== '' && endDate !== '') {
    var startDateObj = new Date(startDate);
    var endDateObj = new Date(endDate);
    var daysDiff = (endDateObj - startDateObj) / (1000 * 60 * 60 * 24);
    
    var comparisonEndDate = new Date(startDateObj);
    comparisonEndDate.setDate(comparisonEndDate.getDate() - 1);
    var comparisonStartDate = new Date(comparisonEndDate);
    comparisonStartDate.setDate(comparisonStartDate.getDate() - daysDiff);
    
    var comparisonCampaigns = getComparisonCampaigns(allCampaigns, comparisonStartDate, comparisonEndDate);
    comparisonKPIs = calculateKPIs(comparisonCampaigns);
  } else {
    // Fallback: Vergleich mit einem Standard-Zeitraum (letzter Monat)
    var oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    var twoMonthsAgo = new Date();
    twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);
    
    var comparisonCampaigns = getComparisonCampaigns(allCampaigns, twoMonthsAgo, oneMonthAgo);
    comparisonKPIs = calculateKPIs(comparisonCampaigns);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* Top KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '24px' }}>
        <KPICard 
          title="Reichweite" 
          value={formatNumber(currentPeriodKPIs.exposedUsers)} 
        />
        <KPICard 
          title="QR Scans" 
          value={formatNumber(currentPeriodKPIs.qrScans)} 
        />
        <KPICard 
          title="Umsatz" 
          value={formatNumber(currentPeriodKPIs.revenue) + ' €'} 
        />
        <KPICard 
          title="Conversion-Rate" 
          value={currentPeriodKPIs.conversionRate.toFixed(2).replace('.', ',') + '%'} 
        />
      </div>

      {/* Kampagnen Manager */}
      <div style={{
        background: 'white',
        borderRadius: '12px',
        padding: '32px',
        border: '1px solid #e5e7eb'
      }}>
        {/* Header mit Filter-Bereich */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '18px', color: '#111827' }}>
              Kampagnen Manager ({filteredCampaigns.length})
            </h3>
            <button
              onClick={() => setPage('neue-kampagne')}
              style={{
                padding: '12px 24px',
                background: '#3b82f6',
                color: 'white',
                borderRadius: '8px',
                fontSize: '14px',
                transition: 'all 0.2s ease',
                cursor: 'pointer',
                border: 'none'
              }}
              onMouseEnter={function(e) {
                e.currentTarget.style.backgroundColor = '#2563eb';
                e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                e.currentTarget.style.opacity = '0.95';
              }}
              onMouseLeave={function(e) {
                e.currentTarget.style.backgroundColor = '#3b82f6';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.opacity = '1';
              }}
            >
              Neue Kampagne buchen
            </button>
          </div>
          
          {/* Filter-Leiste */}
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Such-Input */}
            <div style={{ flex: 1, minWidth: '250px' }}>
              <input
                type="text"
                placeholder="Kampagnen durchsuchen..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  outline: 'none',
                  zIndex: 1
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#3b82f6';
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = '#d1d5db';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              />
            </div>

            {/* Status Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '14px', color: '#6b7280' }}>Status:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  padding: '8px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  backgroundColor: 'white',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer'
                }}
                onMouseEnter={function(e) {
                  e.currentTarget.style.borderColor = '#9ca3af';
                  e.currentTarget.style.backgroundColor = '#f9fafb';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                  e.currentTarget.style.opacity = '0.95';
                }}
                onMouseLeave={function(e) {
                  e.currentTarget.style.borderColor = '#d1d5db';
                  e.currentTarget.style.backgroundColor = 'white';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.opacity = '1';
                }}
              >
                <option value="alle">Alle Status</option>
                <option value="aktiv">Aktiv</option>
                <option value="geplant">Geplant</option>
                <option value="pausiert">Pausiert</option>
                <option value="beendet">Beendet</option>
              </select>
            </div>

            {/* Zeitfenster Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '14px', color: '#6b7280' }}>Zeitfenster:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                style={{
                  padding: '8px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  backgroundColor: 'white',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer'
                }}
                onMouseEnter={function(e) {
                  e.currentTarget.style.borderColor = '#9ca3af';
                  e.currentTarget.style.backgroundColor = '#f9fafb';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                  e.currentTarget.style.opacity = '0.95';
                }}
                onMouseLeave={function(e) {
                  e.currentTarget.style.borderColor = '#d1d5db';
                  e.currentTarget.style.backgroundColor = 'white';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.opacity = '1';
                }}
                placeholder="Start"
              />
              <span style={{ fontSize: '14px', color: '#6b7280' }}>bis</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                style={{
                  padding: '8px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '6px',
                  fontSize: '14px',
                  backgroundColor: 'white',
                  transition: 'all 0.2s ease',
                  cursor: 'pointer'
                }}
                onMouseEnter={function(e) {
                  e.currentTarget.style.borderColor = '#9ca3af';
                  e.currentTarget.style.backgroundColor = '#f9fafb';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                  e.currentTarget.style.opacity = '0.95';
                }}
                onMouseLeave={function(e) {
                  e.currentTarget.style.borderColor = '#d1d5db';
                  e.currentTarget.style.backgroundColor = 'white';
                  e.currentTarget.style.boxShadow = 'none';
                  e.currentTarget.style.opacity = '1';
                }}
                placeholder="Ende"
              />
              {(startDate !== '' || endDate !== '') && (
                <button
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    color: '#6b7280',
                    border: '1px solid #d1d5db',
                    borderRadius: '4px',
                    backgroundColor: 'white',
                    transition: 'all 0.2s ease',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={function(e) {
                    e.currentTarget.style.backgroundColor = '#f9fafb';
                    e.currentTarget.style.borderColor = '#9ca3af';
                    e.currentTarget.style.color = '#374151';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                    e.currentTarget.style.opacity = '0.95';
                  }}
                  onMouseLeave={function(e) {
                    e.currentTarget.style.backgroundColor = 'white';
                    e.currentTarget.style.borderColor = '#d1d5db';
                    e.currentTarget.style.color = '#6b7280';
                    e.currentTarget.style.boxShadow = 'none';
                    e.currentTarget.style.opacity = '1';
                  }}
                >
                  Zurücksetzen
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Kampagnen-Tabelle Header */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '3fr 1fr 1fr 1fr 1fr 1fr',
          gap: '16px',
          padding: '12px 20px',
          backgroundColor: '#f8fafc',
          borderRadius: '8px',
          marginBottom: '12px',
          fontSize: '12px',
          color: '#6b7280',
          textTransform: 'uppercase'
        }}>
          <div>Kampagne</div>
          <div>Status</div>
          <div>Reichweite</div>
          <div>QR Scans</div>
          <div>Umsatz</div>
          <div>Conversion-Rate</div>
        </div>

        {/* Kampagnen-Liste */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {filteredCampaigns.length === 0 && (
            <div style={{
              padding: '40px',
              textAlign: 'center',
              color: '#6b7280',
              fontSize: '14px'
            }}>
              Keine Kampagnen gefunden. Versuchen Sie andere Suchkriterien.
            </div>
          )}
          
          {filteredCampaigns.map(function(campaign) {
            return React.createElement(CampaignRowDetailed, {
              key: campaign.id,
              campaign: campaign
            });
          })}
        </div>
      </div>
    </div>
  );
}

// Hilfsfunktionen f��r KPI-Berechnungen
function calculateKPIs(campaigns) {
  if (campaigns.length === 0) {
    return { exposedUsers: 0, qrScans: 0, revenue: 0, conversionRate: 0 };
  }
  
  var totals = campaigns.reduce(function(acc, campaign) {
    var exposedUsers = parseInt(campaign.exposedUsers.replace(/\./g, ''));
    var qrScans = parseInt(campaign.qrScans.replace(/\./g, ''));
    var revenue = parseFloat(campaign.revenue.replace(/[€\.]/g, ''));
    var conversionRate = parseFloat(campaign.conversionRate.replace('%', '').replace(',', '.'));
    
    return {
      exposedUsers: acc.exposedUsers + exposedUsers,
      qrScans: acc.qrScans + qrScans,
      revenue: acc.revenue + revenue,
      conversionRate: acc.conversionRate + conversionRate
    };
  }, { exposedUsers: 0, qrScans: 0, revenue: 0, conversionRate: 0 });
  
  return {
    exposedUsers: totals.exposedUsers,
    qrScans: totals.qrScans,
    revenue: totals.revenue,
    conversionRate: totals.conversionRate / campaigns.length
  };
}

function getComparisonCampaigns(allCampaigns, startDate, endDate) {
  return allCampaigns.filter(function(campaign) {
    var dateParts = campaign.sendDate.split('.');
    var dateStr = '20' + dateParts[2] + '-' + dateParts[1] + '-' + dateParts[0];
    var campaignDate = new Date(dateStr);
    return campaignDate >= startDate && campaignDate <= endDate;
  });
}

function calculateGrowthPercentage(current, previous) {
  if (previous === 0) {
    return current > 0 ? '+∞%' : '0%';
  }
  
  var growth = ((current - previous) / previous) * 100;
  var rounded = Math.round(growth * 100) / 100;
  var sign = rounded > 0 ? '+' : '';
  
  return sign + rounded.toFixed(2) + '%';
}

function formatNumber(num) {
  // Sichere Behandlung von undefined, null oder nicht-numerischen Werten
  if (num === null || num === undefined || isNaN(num)) {
    return '0';
  }
  
  // Konvertiere zu Zahl falls es ein String ist
  var number = typeof num === 'string' ? parseFloat(num) || 0 : num;
  
  if (number >= 1000000) {
    var millions = Math.floor((number / 1000000) * 10) / 10;
    var millionsParts = millions.toString().split('.');
    if (millionsParts.length === 1) {
      return millionsParts[0] + '.000.000';
    } else {
      var wholePart = parseInt(millionsParts[0]);
      var decimalPart = parseInt(millionsParts[1]);
      var remainder = Math.floor(decimalPart * 100000);
      var remainderStr = remainder.toString();
      while (remainderStr.length < 6) {
        remainderStr = '0' + remainderStr;
      }
      return wholePart + '.' + remainderStr.substring(0, 3) + '.' + remainderStr.substring(3, 6);
    }
  } else if (number >= 1000) {
    var thousands = Math.floor(number / 1000);
    var remainder = number % 1000;
    var remainderStr = remainder.toString();
    
    // Manuelles padding für 3 Stellen
    if (remainder < 10) {
      remainderStr = '00' + remainderStr;
    } else if (remainder < 100) {
      remainderStr = '0' + remainderStr;
    }
    
    return thousands + '.' + remainderStr;
  } else {
    return number.toString();
  }
}

function KPICard({ title, value }) {
  return (
    <div style={{
      background: 'white',
      borderRadius: '12px',
      padding: '24px',
      border: '1px solid #e5e7eb'
    }}>
      <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px', fontWeight: '500' }}>
        {title}
      </p>
      <div style={{ fontSize: '32px', color: '#111827' }}>
        {value}
      </div>
    </div>
  );
}

function KPICardWithGrowth({ title, value, growth }) {
  var isPositive = growth.includes('+');
  return (
    <div style={{
      background: 'white',
      borderRadius: '12px',
      padding: '24px',
      border: '1px solid #e5e7eb'
    }}>
      <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
        {title}
      </p>
      <div style={{ fontSize: '32px', color: '#111827', marginBottom: '8px' }}>
        {value}
      </div>
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        gap: '4px',
        color: isPositive ? '#10b981' : '#ef4444',
        fontSize: '14px'
      }}>
        <span>{isPositive ? '↗' : '↘'}</span>
        <span style={{ fontSize: '14px' }}>{growth}</span>
      </div>
    </div>
  );
}

function TopCampaignItem({ name, cost, cpc, growth, isPositive }) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '12px 0',
      borderBottom: '1px solid #f3f4f6'
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: '12px', color: '#111827', marginBottom: '4px' }}>{name}</div>
        <div style={{ fontSize: '10px', color: '#6b7280' }}>Cost: {cost} | CPC: {cpc}</div>
      </div>
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        gap: '4px',
        color: isPositive ? '#10b981' : '#ef4444',
        fontSize: '12px'
      }}>
        <span>{isPositive ? '↗' : '↘'}</span>
        <span>{growth}</span>
      </div>
    </div>
  );
}

function CampaignRow({ name, duration, status, reach, budget }) {
  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '20px',
      background: '#f8fafc',
      borderRadius: '8px',
      border: '1px solid #e2e8f0'
    }}>
      <div style={{ flex: 1 }}>
        <p style={{ color: '#111827', marginBottom: '6px', fontWeight: '500', fontSize: '15px' }}>
          {name}
        </p>
        <p style={{ fontSize: '13px', color: '#6b7280', marginBottom: '8px' }}>
          {duration}
        </p>
        <span style={{
          padding: '4px 12px',
          fontSize: '12px',
          background: status === 'Live' ? '#dcfce7' : status === 'In Planung' ? '#fef3c7' : '#f3f4f6',
          color: status === 'Live' ? '#166534' : status === 'In Planung' ? '#92400e' : '#6b7280',
          borderRadius: '16px',
          fontWeight: '500'
        }}>
          {status}
        </span>
      </div>
      <div style={{ textAlign: 'right', minWidth: '140px' }}>
        <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '4px' }}>
          {reach}
        </p>
        <p style={{ color: '#111827', fontSize: '16px', fontWeight: '600' }}>
          {budget}
        </p>
      </div>
    </div>
  );
}

function CampaignRowDetailed({ campaign }) {
  var getStatusColor = function(status) {
    if (status === 'aktiv') return { bg: '#dcfce7', text: '#166534' };
    if (status === 'geplant') return { bg: '#fef3c7', text: '#92400e' };
    if (status === 'pausiert') return { bg: '#fed7d7', text: '#9b2c2c' };
    if (status === 'beendet') return { bg: '#f3f4f6', text: '#6b7280' };
    return { bg: '#f3f4f6', text: '#6b7280' };
  };

  var statusColors = getStatusColor(campaign.status);
  var statusText = campaign.status;
  if (campaign.status === 'aktiv') statusText = 'Aktiv';
  if (campaign.status === 'geplant') statusText = 'Geplant';
  if (campaign.status === 'pausiert') statusText = 'Pausiert';
  if (campaign.status === 'beendet') statusText = 'Beendet';

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '3fr 1fr 1fr 1fr 1fr 1fr',
      gap: '16px',
      padding: '16px 20px',
      backgroundColor: 'white',
      borderRadius: '8px',
      border: '1px solid #e5e7eb',
      alignItems: 'center',
      marginBottom: '4px'
    }}>
      {/* Kampagnen-Info */}
      <div>
        <div style={{ fontSize: '14px', color: '#111827', marginBottom: '4px' }}>
          {campaign.name}
        </div>
        <div style={{ fontSize: '12px', color: '#6b7280' }}>
          Versanddatum: {campaign.sendDate}
        </div>
      </div>

      {/* Status */}
      <div>
        <span style={{
          padding: '4px 8px',
          fontSize: '11px',
          backgroundColor: statusColors.bg,
          color: statusColors.text,
          borderRadius: '12px',
          textTransform: 'uppercase'
        }}>
          {statusText}
        </span>
      </div>

      {/* Reichweite */}
      <div style={{ fontSize: '14px', color: '#111827' }}>
        {campaign.exposedUsers}
      </div>

      {/* QR Scans */}
      <div style={{ fontSize: '14px', color: '#111827' }}>
        {campaign.qrScans}
      </div>

      {/* Umsatz */}
      <div style={{ fontSize: '14px', color: '#111827' }}>
        {campaign.revenue}
      </div>

      {/* Conversion Rate */}
      <div style={{ fontSize: '14px', color: '#111827' }}>
        {campaign.conversionRate}
      </div>
    </div>
  );
}

function NeuKampagnePage({ setPage, setSelectedCampaignId }) {
  const [zeitraumFilter, setZeitraumFilter] = useState('alle');
  const [requestedCampaigns, setRequestedCampaigns] = useState([]);
  const [userAnfragen, setUserAnfragen] = useState([]);
  const [loading, setLoading] = useState(true);

  // Hole User-spezifische angefragte Kampagnen aus localStorage
  var getRequestedCampaigns = function() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        var userId = getUserId(); // Hole aktuelle User-ID
        var storageKey = 'eeloy_requested_campaigns_' + userId;
        var requestedCampaigns = localStorage.getItem(storageKey);
        var campaigns = requestedCampaigns ? JSON.parse(requestedCampaigns) : [];
        console.log('📋 Geladene angefragte Kampagnen aus localStorage für User ' + userId + ':', campaigns);
        return campaigns;
      } catch (e) {
        console.log('❌ Fehler beim Laden der angefragten Kampagnen:', e);
        return [];
      }
    }
    console.log('❌ localStorage nicht verfügbar');
    return [];
  };

  // Hole User-ID für localStorage-Scoping
  var getUserId = function() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        var userData = localStorage.getItem('eeloy_current_user');
        if (userData) {
          var user = JSON.parse(userData);
          return user.id || user.email || 'anonymous';
        }
      } catch (e) {
        console.log('Fehler beim Ermitteln der User-ID:', e);
      }
    }
    return 'anonymous';
  };

  // Lade User-Anfragen aus der Datenbank
  var loadUserAnfragen = async function() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        var userData = localStorage.getItem('eeloy_current_user');
        if (userData) {
          var user = JSON.parse(userData);
          var authToken = user.access_token || publicAnonKey;
          
          var response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/campaigns/list`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${authToken}`
            }
          });

          if (response.ok) {
            var result = await response.json();
            if (result.success && result.campaigns) {
              setUserAnfragen(result.campaigns);
              console.log('✅ User-Anfragen aus Datenbank geladen:', result.campaigns.length);
            }
          }
        }
      }
    } catch (error) {
      console.log('Fehler beim Laden der User-Anfragen:', error);
    } finally {
      setLoading(false);
    }
  };

  // Prüfe ob eine Kampagne bereits angefragt wurde (localStorage ODER Datenbank)
  var isCampaignRequested = function(campaignId) {
    // Prüfe localStorage
    var localStorageRequested = requestedCampaigns.indexOf(campaignId) !== -1;
    
    // Prüfe Datenbank-Anfragen - vergleiche mit Kampagnen-Namen
    var geplanteCampaigns = [
      { id: 1, title: 'PRND 01/26' },
      { id: 2, title: 'PRND 03/26' },
      { id: 3, title: 'PRND 05/26' },
      { id: 4, title: 'PRND 07/26' },
      { id: 5, title: 'PRND 09/26' },
      { id: 6, title: 'PRND 11/26' }
    ];
    
    var campaign = geplanteCampaigns.find(function(c) { return c.id === campaignId; });
    var campaignName = campaign ? campaign.title : null;
    
    var databaseRequested = false;
    if (campaignName) {
      databaseRequested = userAnfragen.some(function(anfrage) {
        return anfrage.campaignName === campaignName;
      });
    }
    
    var isRequested = localStorageRequested || databaseRequested;
    
    if (isRequested) {
      console.log('🔍 Kampagne ' + campaignId + ' (' + campaignName + ') ist angefragt:', {
        localStorage: localStorageRequested,
        database: databaseRequested
      });
    }
    
    return isRequested;
  };
  
  // Lade beim ersten Rendern
  React.useEffect(() => {
    var campaigns = getRequestedCampaigns();
    setRequestedCampaigns(campaigns);
    loadUserAnfragen();
    console.log('🔄 Kampagnen-Status beim Laden der Seite:', campaigns);
    
    // Event-Listener für localStorage-Updates
    var handleCampaignRequested = function() {
      console.log('🔄 Campaign requested event detected, reloading localStorage...');
      var updatedCampaigns = getRequestedCampaigns();
      setRequestedCampaigns(updatedCampaigns);
      // Auch Datenbank neu laden für Vollständigkeit
      loadUserAnfragen();
    };
    
    window.addEventListener('eeloy-campaign-requested', handleCampaignRequested);
    window.addEventListener('storage', handleCampaignRequested);
    
    // Cleanup
    return function() {
      window.removeEventListener('eeloy-campaign-requested', handleCampaignRequested);
      window.removeEventListener('storage', handleCampaignRequested);
    };
  }, []);
  
  // Funktion zum Entfernen einer angefragten Kampagne (für Admin/Debug)
  var removeRequestedCampaign = function(campaignId) {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        var currentRequested = getRequestedCampaigns();
        var updatedRequested = currentRequested.filter(function(id) { return id !== campaignId; });
        var userId = getUserId();
        var storageKey = 'eeloy_requested_campaigns_' + userId;
        localStorage.setItem(storageKey, JSON.stringify(updatedRequested));
        setRequestedCampaigns(updatedRequested);
        console.log('🗑️ Kampagne ' + campaignId + ' aus localStorage für User ' + userId + ' entfernt');
      } catch (e) {
        console.log('❌ Fehler beim Entfernen der angefragten Kampagne:', e);
      }
    }
  };

  // Funktion zum Hinzufügen einer Kampagne (Debug/Testing)
  var addRequestedCampaign = function(campaignId) {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        var currentRequested = getRequestedCampaigns();
        if (currentRequested.indexOf(campaignId) === -1) {
          currentRequested.push(campaignId);
          var userId = getUserId();
          var storageKey = 'eeloy_requested_campaigns_' + userId;
          localStorage.setItem(storageKey, JSON.stringify(currentRequested));
          setRequestedCampaigns(currentRequested);
          console.log('✅ Kampagne ' + campaignId + ' zu localStorage für User ' + userId + ' hinzugefügt');
        }
      } catch (e) {
        console.log('❌ Fehler beim Hinzufügen der angefragten Kampagne:', e);
      }
    }
  };

  // Beispiel-Daten für geplante Kampagnen mit geplanten Versanddaten
  var geplanteCampaigns = [
    {
      id: 1,
      title: 'PRND 01/26',
      description: 'Hochwertige Zielgruppe mit attraktiven Konditionen durch geteilte Kampagne',
      badges: [],
      preis: 'ab 1,20 € pro Kontakt',
      zeitraum: 'q2',
      geplantesVersanddatum: '15.01.26'
    },
    {
      id: 2,
      title: 'PRND 03/26',
      description: 'Präzise Zielgruppenansprache mit flexiblen Buchungsoptionen',
      badges: [],
      preis: 'ab 1,50 € pro Kontakt',
      zeitraum: 'q2',
      geplantesVersanddatum: '15.03.26'
    },
    {
      id: 3,
      title: 'PRND 05/26',
      description: 'Umfassende Reichweite mit optimiertem Preis-Leistungs-Verhältnis',
      badges: [],
      preis: 'ab 0,95 € pro Kontakt',
      zeitraum: 'q2',
      geplantesVersanddatum: '15.05.26'
    },
    {
      id: 4,
      title: 'PRND 07/26',
      description: 'Zielgruppenorientierte Kampagne mit maximaler Flexibilität',
      badges: [],
      preis: 'ab 1,35 € pro Kontakt',
      zeitraum: 'q3',
      geplantesVersanddatum: '15.07.26'
    },
    {
      id: 5,
      title: 'PRND 09/26',
      description: 'Exklusive Zielgruppenansprache für anspruchsvolle Kampagnen',
      badges: [],
      preis: 'ab 1,80 € pro Kontakt',
      zeitraum: 'q3',
      geplantesVersanddatum: '15.09.26'
    },
    {
      id: 6,
      title: 'PRND 11/26',
      description: 'Breite Zielgruppenabdeckung mit kostengünstigen Konditionen',
      badges: [],
      preis: 'ab 1,10 € pro Kontakt',
      zeitraum: 'q4',
      geplantesVersanddatum: '15.11.26'
    }
  ];

  // Filter anwenden
  var filteredCampaigns = geplanteCampaigns.filter(function(campaign) {
    return zeitraumFilter === 'alle' || campaign.zeitraum === zeitraumFilter;
  });

  var getBadgeColor = function(badge) {
    if (badge === 'Premium') return { bg: '#fef3c7', text: '#92400e' };
    if (badge === 'Standard') return { bg: '#dbeafe', text: '#1e40af' };
    if (badge === 'Sponsored Content') return { bg: '#dcfce7', text: '#166534' };
    return { bg: '#f3f4f6', text: '#6b7280' };
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {/* Kampagnen Container */}
      <div style={{
        background: 'white',
        borderRadius: '12px',
        border: '1px solid #e5e7eb',
        padding: '32px'
      }}>
        {/* Filterleiste */}
        <div style={{
          display: 'flex',
          gap: '16px',
          marginBottom: '32px',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '14px', color: '#6b7280' }}>Zeitraum:</span>
            <select
              value={zeitraumFilter}
              onChange={(e) => setZeitraumFilter(e.target.value)}
              style={{
                padding: '8px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: 'white',
                transition: 'all 0.2s ease',
                cursor: 'pointer'
              }}
              onMouseEnter={function(e) {
                e.currentTarget.style.borderColor = '#9ca3af';
                e.currentTarget.style.backgroundColor = '#f9fafb';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                e.currentTarget.style.opacity = '0.95';
              }}
              onMouseLeave={function(e) {
                e.currentTarget.style.borderColor = '#d1d5db';
                e.currentTarget.style.backgroundColor = 'white';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.opacity = '1';
              }}
            >
              <option value="alle">Alle Zeiträume</option>
              <option value="q2">Quartal 2</option>
              <option value="q3">Quartal 3</option>
              <option value="q4">Quartal 4</option>
            </select>
          </div>

          <div style={{ marginLeft: 'auto', fontSize: '14px', color: '#6b7280' }}>
            {filteredCampaigns.length} Kampagnen verfügbar
          </div>
        </div>



        {/* Kampagnen Liste */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px'
        }}>
          {filteredCampaigns.map(function(campaign) {
            var isRequested = isCampaignRequested(campaign.id);
            
            return React.createElement('div', {
              key: campaign.id,
              style: {
                border: '1px solid #e5e7eb',
                borderRadius: '12px',
                padding: '24px',
                backgroundColor: 'white',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                position: 'relative'
              }
            }, [
              React.createElement('div', {
                key: 'content',
                style: {
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '24px'
                }
              }, [
                React.createElement('div', {
                  key: 'left',
                  style: { flex: 1 }
                }, [
                  React.createElement('h4', {
                    key: 'title',
                    style: { fontSize: '18px', color: '#111827', marginBottom: '16px' }
                  }, campaign.title),
                  React.createElement('div', {
                    key: 'versanddatum',
                    style: { 
                      fontSize: '13px', 
                      color: '#374151', 
                      marginBottom: '12px',
                      padding: '4px 8px',
                      backgroundColor: '#f3f4f6',
                      borderRadius: '4px',
                      display: 'inline-block'
                    }
                  }, 'Geplantes Versanddatum: ' + campaign.geplantesVersanddatum),
                  // Labels für geteilte Kosten / exklusive Platzierung
                  React.createElement('div', {
                    key: 'labels',
                    style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }
                  }, [
                    // Geteilte Kosten für alle Kampagnen
                    React.createElement('span', {
                      key: 'shared-costs',
                      style: {
                        padding: '6px 12px',
                        fontSize: '12px',
                        backgroundColor: '#dcfce7',
                        color: '#166534',
                        borderRadius: '16px',
                        fontWeight: '500'
                      }
                    }, 'Geteilte Kosten möglich'),
                    // Exklusive Platzierung für alle Kampagnen
                    React.createElement('span', {
                      key: 'exclusive-placement',
                      style: {
                        padding: '6px 12px',
                        fontSize: '12px',
                        backgroundColor: '#fef3c7',
                        color: '#92400e',
                        borderRadius: '16px',
                        fontWeight: '500'
                      }
                    }, 'Exklusive Platzierung möglich')
                  ]),
                  campaign.badges.length > 0 ? React.createElement('div', {
                    key: 'badges',
                    style: { display: 'flex', gap: '8px', flexWrap: 'wrap' }
                  }, campaign.badges.map(function(badge) {
                    var colors = getBadgeColor(badge);
                    return React.createElement('span', {
                      key: badge,
                      style: {
                        padding: '4px 8px',
                        fontSize: '12px',
                        backgroundColor: colors.bg,
                        color: colors.text,
                        borderRadius: '6px'
                      }
                    }, badge);
                  })) : null
                ]),
                React.createElement('div', {
                  key: 'right',
                  style: { 
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    justifyContent: 'space-between',
                    minWidth: '200px'
                  }
                }, [
                  React.createElement('div', {
                    key: 'price',
                    style: { fontSize: '18px', color: '#3b82f6', marginBottom: '16px' }
                  }, campaign.preis),
                  React.createElement('div', {
                    key: 'buttons',
                    style: { 
                      display: 'flex', 
                      flexDirection: 'column', 
                      gap: '8px'
                    }
                  }, [
                    // Vorschau Button - nur für Kampagnen 1 und 2
                    (campaign.id === 1 || campaign.id === 2) ? React.createElement('button', {
                      key: 'preview-btn',
                      style: {
                        padding: '8px 16px',
                        backgroundColor: '#f3f4f6',
                        color: '#374151',
                        border: '1px solid #d1d5db',
                        borderRadius: '6px',
                        fontSize: '13px',
                        textAlign: 'center',
                        transition: 'all 0.2s ease',
                        cursor: 'pointer'
                      },
                      onMouseEnter: function(e) {
                        e.currentTarget.style.backgroundColor = '#e5e7eb';
                        e.currentTarget.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.15)';
                        e.currentTarget.style.opacity = '0.95';
                      },
                      onMouseLeave: function(e) {
                        e.currentTarget.style.backgroundColor = '#f3f4f6';
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.opacity = '1';
                      },
                      onClick: function() {
                        // Öffne PDF in neuem Tab - Placeholder Link
                        window.open('/pdf/prnd-' + campaign.id + '-preview.pdf', '_blank');
                      }
                    }, 'Magazin-Vorschau') : null,
                    // Hauptbutton
                    React.createElement('button', {
                      key: 'main-btn',
                      style: {
                        padding: '10px 16px',
                        backgroundColor: isRequested ? '#9ca3af' : '#3b82f6',
                        color: 'white',
                        borderRadius: '8px',
                        fontSize: '14px',
                        minWidth: '120px',
                        minHeight: '38px',
                        transition: 'backgroundColor 0.2s ease, color 0.2s ease, opacity 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease',
                        cursor: isRequested ? 'not-allowed' : 'pointer',
                        opacity: isRequested ? 0.7 : 1,
                        border: 'none',
                        outline: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        whiteSpace: 'nowrap'
                      },
                      onMouseEnter: function(e) {
                        // Aktuelle Überprüfung beim Hover
                        var isCurrentlyRequested = isCampaignRequested(campaign.id);
                        
                        if (!isCurrentlyRequested) {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                          e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                          e.currentTarget.style.opacity = '0.95';
                        }
                      },
                      onMouseLeave: function(e) {
                        // Aktuelle Überprüfung beim Mouse Leave
                        var isCurrentlyRequested = isCampaignRequested(campaign.id);
                        
                        if (!isCurrentlyRequested) {
                          e.currentTarget.style.backgroundColor = '#3b82f6';
                          e.currentTarget.style.boxShadow = 'none';
                          e.currentTarget.style.opacity = '1';
                        }
                      },
                      onClick: function() {
                        // Doppelte Überprüfung mit aktuellem localStorage-Status
                        var isCurrentlyRequested = isCampaignRequested(campaign.id);
                        console.log('��� Button-Click - Aktuelle localStorage-Daten:', requestedCampaigns);
                        console.log('🔍 Button-Click - Prüfe Kampagne ID:', campaign.id);
                        
                        if (!isCurrentlyRequested) {
                          console.log('✅ Kampagne nicht angefragt, öffne Buchungsseite');
                          setSelectedCampaignId(campaign.id);
                          setPage('kampagne-buchen');
                        } else {
                          console.log('❌ Kampagne bereits angefragt, Button sollte deaktiviert sein');
                        }
                      }
                    }, isRequested ? 'Angefragt' : 'Jetzt einbuchen')
                  ])
                ])
              ])
            ]);
          })}
        </div>

        {filteredCampaigns.length === 0 && (
          <div style={{
            textAlign: 'center',
            padding: '48px',
            color: '#6b7280'
          }}>
            <p style={{ fontSize: '16px', marginBottom: '8px' }}>Keine Kampagnen gefunden</p>
            <p style={{ fontSize: '14px' }}>Versuchen Sie andere Filter-Einstellungen</p>
          </div>
        )}
      </div>
    </div>
  );
}

function KampagneBuchenPage({ selectedCampaignId, setPage, currentUser }) {
  const [currentStep, setCurrentStep] = useState(0); // Beginnt jetzt bei 0
  const [selectedMarken, setSelectedMarken] = useState([]);
  const [selectedAlter, setSelectedAlter] = useState([]);
  const [selectedKundentyp, setSelectedKundentyp] = useState('');
  const [selectedRegionen, setSelectedRegionen] = useState([]);
  const [selectedPlacement, setSelectedPlacement] = useState('');
  
  // Premium-Filter State
  const [selectedFahrzeugtyp, setSelectedFahrzeugtyp] = useState([]);
  const [selectedUnfallfrei, setSelectedUnfallfrei] = useState('');
  const [selectedHalterAlter, setSelectedHalterAlter] = useState('');

  // Neue States für geteilte vs. individuelle Kampagnen
  const [kampagnenModus, setKampagnenModus] = useState(''); // 'geteilt' oder 'individuell'
  const [selectedSharedFilter, setSelectedSharedFilter] = useState(null);

  // Zusätzliche Kampagnendaten
  const [budget, setBudget] = useState(0);
  const [laufzeit, setLaufzeit] = useState(0);
  const [startdatum, setStartdatum] = useState('');

  // Persönliche Daten States
  const [personalData, setPersonalData] = useState({
    vorname: '',
    nachname: '',
    position: '',
    firmenname: '',
    branche: '',
    website: '',
    email: '',
    telefon: '',
    zusatzinfos: '',
    agbAccepted: false,
    newsletterAccepted: false
  });

  // Kampagnendaten für Preisbestimmung
  var geplanteCampaigns = [
    { id: 1, title: 'PRND 01/26', preis: 'ab 1,20 € pro Kontakt' },
    { id: 2, title: 'PRND 03/26', preis: 'ab 1,50 € pro Kontakt' },
    { id: 3, title: 'PRND 05/26', preis: 'ab 0,95 € pro Kontakt' },
    { id: 4, title: 'PRND 07/26', preis: 'ab 1,35 ��� pro Kontakt' },
    { id: 5, title: 'PRND 09/26', preis: 'ab 1,80 € pro Kontakt' },
    { id: 6, title: 'PRND 11/26', preis: 'ab 1,10 € pro Kontakt' }
  ];

  // Finde die gewählte Kampagne und extrahiere den Preis
  var selectedCampaign = geplanteCampaigns.find(function(campaign) {
    return campaign.id === selectedCampaignId;
  });

  // Extrahiere den Preis aus dem String "ab X,XX ������ pro Kontakt"
  var basePreis = 0.80; // Fallback
  var campaignName = 'Unbekannte Kampagne'; // Fallback
  if (selectedCampaign) {
    campaignName = selectedCampaign.title;
    var preisString = selectedCampaign.preis;
    // Extrahiere "1,20" aus "ab 1,20 € pro Kontakt"
    var preisMatch = preisString.match(/ab ([0-9],[0-9]{2})/);
    if (preisMatch) {
      var preisStr = preisMatch[1].replace(',', '.');
      basePreis = parseFloat(preisStr);
    }
  }

  // Basis-Werte für Berechnung (Gesamtkontakte maximal erreichbar)
  var maxKontakte = 320000;

  // State für dynamische geteilte Kampagnen - only declared once
  const [dynamicSharedCampaigns, setDynamicSharedCampaigns] = useState([]);
  const [loadingSharedCampaigns, setLoadingSharedCampaigns] = useState(false);

  // Load dynamic shared campaigns function
  var loadDynamicSharedCampaigns = async function() {
    console.log('🔄 Starting to load dynamic shared campaigns');
    try {
      setLoadingSharedCampaigns(true);
      const authToken = currentUser?.access_token || publicAnonKey;
      console.log('🔍 Using auth token type:', authToken === publicAnonKey ? 'public' : 'user');
      
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/shared-campaigns`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });

      console.log('📥 Shared campaigns API response status:', response.status);

      if (response.ok) {
        const result = await response.json();
        console.log('📊 Shared campaigns API result:', result);
        
        if (result.success && result.campaigns) {
          setDynamicSharedCampaigns(result.campaigns);
          console.log(`✅ Loaded ${result.campaigns.length} dynamic shared campaigns for booking flow`);
        } else {
          console.log('⚠️ API returned success but no campaigns data');
          setDynamicSharedCampaigns([]);
        }
      } else {
        console.log('❌ Fehler beim Laden der dynamischen geteilten Kampagnen - verwende Fallback-Daten');
        setDynamicSharedCampaigns([]);
      }
    } catch (error) {
      console.error('❌ Netzwerkfehler beim Laden der dynamischen geteilten Kampagnen:', error);
      setDynamicSharedCampaigns([]);
    } finally {
      console.log('🏁 Finished loading shared campaigns');
      setLoadingSharedCampaigns(false);
    }
  };

  // Nur noch dynamische geteilte Kampagnen anzeigen
  var verfuegbareSharedFilter = dynamicSharedCampaigns
    .filter(function(campaign) { 
      // Nur aktive Kampagnen anzeigen
      if (campaign.status !== 'aktiv') return false;
      
      // Nur Kampagnen anzeigen, die für die aktuelle Kampagne verfügbar sind
      if (campaign.verfügbareFürKampagnen && campaign.verfügbareFürKampagnen.length > 0) {
        return campaign.verfügbareFürKampagnen.indexOf(campaignName) !== -1;
      }
      
      // Falls keine spezifische Verfügbarkeit definiert ist, für alle Kampagnen anzeigen (Rückwärtskompatibilität)
      return true;
    })
    .map(function(campaign, index) {
      return {
        id: campaign.id, // Verwende direkte ID ohne Offset
        titel: campaign.titel || campaign.beschreibung || 'Unbenannte Zielgruppe',
        beschreibung: campaign.beschreibung || '',
        marken: campaign.marken || [],
        alter: campaign.alter || [],
        kundentyp: campaign.kundentyp || 'privat',
        regionen: campaign.regionen || [],
        kontakte: campaign.kontakte || 0,
        teilnehmerAnzahl: parseInt(campaign.aktuelleteilnehmer) || parseInt(campaign.maxTeilnehmer) || 1,
        maxTeilnehmer: campaign.maxTeilnehmer || 5,
        aktuelleteilnehmer: campaign.aktuelleteilnehmer || 0,
        ersparnis: campaign.ersparnis || 0,
        status: campaign.status || 'aktiv',
        erstelltAm: campaign.erstelltAm,
        erstelltVon: campaign.erstelltVon,
        bearbeitetAm: campaign.bearbeitetAm,
        isDynamic: true, // Flag to identify dynamic campaigns
        originalId: campaign.id,
        verfügbareFürKampagnen: campaign.verfügbareFürKampagnen || []
      };
    });

  // Lade dynamische geteilte Kampagnen beim ersten Rendering
  useEffect(() => {
    loadDynamicSharedCampaigns();
  }, []);

  // Berechne aktuelle Werte basierend auf Filtern
  var aktuelleKontakte = maxKontakte;
  var aktuellerPreis = basePreis;

  // Geteilte Kampagne: Verwende vorausgewählte Filter
  if (kampagnenModus === 'geteilt' && selectedSharedFilter) {
    var sharedFilter = verfuegbareSharedFilter.find(function(filter) { 
      return filter.id === selectedSharedFilter; 
    });
    if (sharedFilter) {
      aktuelleKontakte = sharedFilter.kontakte;
      // Neue Preislogik: Preis wird auf die Anzahl der Brands aufgeteilt
      aktuellerPreis = basePreis / sharedFilter.teilnehmerAnzahl;
    }
  } else if (kampagnenModus === 'individuell') {
    // Individuelle Kampagne: keine Änderung am Basis-Preis
    aktuellerPreis = basePreis;
  }

  // Reduziere Kontakte basierend auf Filtern (nur bei individueller Kampagne)
  if (kampagnenModus === 'individuell' && selectedMarken.length > 0) {
    // Jede Automarke repräsentiert ca. 20-25% der Gesamtkontakte
    aktuelleKontakte = Math.floor(aktuelleKontakte * 0.22 * selectedMarken.length);
    // Begrenze auf maximal verfügbare Kontakte
    if (aktuelleKontakte > maxKontakte) aktuelleKontakte = maxKontakte;
  }
  if (kampagnenModus === 'individuell' && selectedAlter.length > 0) {
    // Altersgruppen teilen die verfügbaren Kontakte weiter auf
    aktuelleKontakte = Math.floor(aktuelleKontakte * 0.35 * selectedAlter.length);
  }
  if (kampagnenModus === 'individuell' && selectedKundentyp !== '') {
    // Privat vs. Geschäft: ca. 70% Privat, 30% Geschäft
    aktuelleKontakte = Math.floor(aktuelleKontakte * (selectedKundentyp === 'privat' ? 0.7 : 0.3));
  }
  if (kampagnenModus === 'individuell' && selectedRegionen.length > 0) {
    // Regionale Verteilung: größere Bundesländer haben mehr Kontakte
    var regionFactor = 0;
    selectedRegionen.forEach(function(region) {
      if (region === 'Bayern' || region === 'Nordrhein-Westfalen') {
        regionFactor += 0.25; // Große Bundesländer
      } else if (region === 'Baden-Württemberg') {
        regionFactor += 0.20;
      } else {
        regionFactor += 0.15; // Kleinere Bundesländer
      }
    });
    aktuelleKontakte = Math.floor(aktuelleKontakte * regionFactor);
  }

  // Premium-Filter reduzieren ebenfalls die Kontakte (nur bei individueller Kampagne)
  if (kampagnenModus === 'individuell' && selectedFahrzeugtyp.length > 0) {
    // Fahrzeugtypen: Jeder Typ repräsentiert ca. 15-20% der verfügbaren Kontakte
    aktuelleKontakte = Math.floor(aktuelleKontakte * 0.18 * selectedFahrzeugtyp.length);
    if (aktuelleKontakte > maxKontakte) aktuelleKontakte = maxKontakte;
  }
  if (kampagnenModus === 'individuell' && selectedUnfallfrei !== '') {
    // Unfallfreiheit: Längere Zeiten = weniger Kontakte
    var unfallFactor = selectedUnfallfrei === '1jahr' ? 0.8 : 
                      selectedUnfallfrei === '3jahre' ? 0.6 : 
                      selectedUnfallfrei === '5jahre' ? 0.4 : 
                      selectedUnfallfrei === '10jahre' ? 0.25 : 1;
    aktuelleKontakte = Math.floor(aktuelleKontakte * unfallFactor);
  }
  if (kampagnenModus === 'individuell' && selectedHalterAlter !== '') {
    // Altersgruppen: Mittelere Altersgruppen haben mehr Kontakte
    var alterFactor = selectedHalterAlter === '18-25' ? 0.3 :
                     selectedHalterAlter === '25-35' ? 0.4 :
                     selectedHalterAlter === '35-60' ? 0.35 :
                     selectedHalterAlter === '60+' ? 0.2 : 1;
    aktuelleKontakte = Math.floor(aktuelleKontakte * alterFactor);
  }

  // Sicherstellen, dass die Kontakte nicht unter ein Minimum fallen (nur bei individueller Kampagne)
  if (kampagnenModus === 'individuell' && aktuelleKontakte < 1000 && (selectedMarken.length > 0 || selectedAlter.length > 0 || selectedKundentyp !== '' || selectedRegionen.length > 0 || selectedFahrzeugtyp.length > 0 || selectedUnfallfrei !== '' || selectedHalterAlter !== '')) {
    aktuelleKontakte = 1000; // Mindestreichweite
  }

  // Standard-Filter sind jetzt kostenlos - keine Aufschläge mehr
  
  // Premium-Filter Preisaufschläge - nur bei individueller Kampagne
  if (kampagnenModus === 'individuell' && selectedFahrzeugtyp.length > 0) {
    aktuellerPreis = aktuellerPreis + 0.30; // Premium-Aufschlag für Fahrzeugtyp
  }
  if (kampagnenModus === 'individuell' && selectedUnfallfrei !== '') {
    aktuellerPreis = aktuellerPreis + 0.25; // Premium-Aufschlag für Unfallfreiheit
  }
  if (kampagnenModus === 'individuell' && selectedHalterAlter !== '') {
    aktuellerPreis = aktuellerPreis + 0.20; // Premium-Aufschlag für Halteralter
  }

  // Platzierungsaufschlag
  if (selectedPlacement === 'premium') {
    aktuellerPreis = aktuellerPreis + 0.40;
  } else if (selectedPlacement === 'standard') {
    aktuellerPreis = aktuellerPreis + 0.20;
  } else if (selectedPlacement === 'sidebar') {
    aktuellerPreis = aktuellerPreis + 0.15;
  } else if (selectedPlacement === 'header') {
    aktuellerPreis = aktuellerPreis + 0.25;
  }

  var gesamtkosten = Math.floor(aktuelleKontakte * aktuellerPreis);

  // Bestimme, ob Werte in der Live-Kalkulation angezeigt werden sollen
  var shouldShowValues = (kampagnenModus === 'individuell') || 
                         (kampagnenModus === 'geteilt' && selectedSharedFilter !== null);

  // Sammle individuelle Filter für die Datenübertragung
  var individualFilters = [];
  if (kampagnenModus === 'individuell') {
    if (selectedMarken.length > 0) individualFilters.push({type: 'marken', values: selectedMarken});
    if (selectedAlter.length > 0) individualFilters.push({type: 'alter', values: selectedAlter});
    if (selectedKundentyp !== '') individualFilters.push({type: 'kundentyp', value: selectedKundentyp});
    if (selectedRegionen.length > 0) individualFilters.push({type: 'regionen', values: selectedRegionen});
    if (selectedFahrzeugtyp.length > 0) individualFilters.push({type: 'fahrzeugtyp', values: selectedFahrzeugtyp});
    if (selectedUnfallfrei !== '') individualFilters.push({type: 'unfallfrei', value: selectedUnfallfrei});
    if (selectedHalterAlter !== '') individualFilters.push({type: 'halterAlter', value: selectedHalterAlter});
  }

  var toggleMarke = function(marke) {
    if (selectedMarken.indexOf(marke) !== -1) {
      setSelectedMarken(selectedMarken.filter(function(m) { return m !== marke; }));
    } else {
      setSelectedMarken(selectedMarken.concat([marke]));
    }
  };

  var toggleAlter = function(alter) {
    if (selectedAlter.indexOf(alter) !== -1) {
      setSelectedAlter(selectedAlter.filter(function(a) { return a !== alter; }));
    } else {
      setSelectedAlter(selectedAlter.concat([alter]));
    }
  };

  var toggleRegion = function(region) {
    if (selectedRegionen.indexOf(region) !== -1) {
      setSelectedRegionen(selectedRegionen.filter(function(r) { return r !== region; }));
    } else {
      setSelectedRegionen(selectedRegionen.concat([region]));
    }
  };

  var toggleFahrzeugtyp = function(typ) {
    if (selectedFahrzeugtyp.indexOf(typ) !== -1) {
      setSelectedFahrzeugtyp(selectedFahrzeugtyp.filter(function(t) { return t !== typ; }));
    } else {
      setSelectedFahrzeugtyp(selectedFahrzeugtyp.concat([typ]));
    }
  };



  var formatPrice = function(price) {
    return price.toFixed(2).replace('.', ',');
  };

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: '32px' }}>
        {/* Hauptbereich */}
        <div style={{ flex: 1 }}>
          {/* Stepper */}
          <div style={{
            background: 'white',
            borderRadius: '12px',
            padding: '32px',
            border: '1px solid #e5e7eb',
            marginBottom: '24px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '32px' }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: currentStep >= 0 ? '#3b82f6' : '#e5e7eb',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  fontSize: '16px',
                  marginRight: '12px',
                  minWidth: '40px',
                  minHeight: '40px'
                }}>
                  1
                </div>
                <div>
                  <div style={{ fontSize: '14px', color: '#111827' }}>Schritt 1</div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>Kampagnen-Art</div>
                </div>
              </div>
              
              <div style={{ width: '40px', height: '2px', backgroundColor: currentStep >= 1 ? '#3b82f6' : '#e5e7eb', margin: '0 16px' }} />
              
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: currentStep >= 1 ? '#3b82f6' : '#e5e7eb',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  fontSize: '16px',
                  marginRight: '12px',
                  minWidth: '40px',
                  minHeight: '40px'
                }}>
                  2
                </div>
                <div>
                  <div style={{ fontSize: '14px', color: '#111827' }}>Schritt 2</div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>Zielgruppe wählen</div>
                </div>
              </div>
              
              <div style={{ width: '40px', height: '2px', backgroundColor: currentStep >= 2 ? '#3b82f6' : '#e5e7eb', margin: '0 16px' }} />
              
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: currentStep >= 2 ? '#3b82f6' : '#e5e7eb',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  fontSize: '16px',
                  marginRight: '12px',
                  minWidth: '40px',
                  minHeight: '40px'
                }}>
                  3
                </div>
                <div>
                  <div style={{ fontSize: '14px', color: '#111827' }}>Schritt 3</div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>Werbeplatz auswählen</div>
                </div>
              </div>
              
              <div style={{ width: '40px', height: '2px', backgroundColor: currentStep >= 3 ? '#3b82f6' : '#e5e7eb', margin: '0 16px' }} />
              
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: currentStep >= 3 ? '#3b82f6' : '#e5e7eb',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  fontSize: '16px',
                  marginRight: '12px',
                  minWidth: '40px',
                  minHeight: '40px'
                }}>
                  4
                </div>
                <div>
                  <div style={{ fontSize: '14px', color: '#111827' }}>Schritt 4</div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>Persönliche Daten</div>
                </div>
              </div>
              
              <div style={{ width: '40px', height: '2px', backgroundColor: currentStep >= 4 ? '#3b82f6' : '#e5e7eb', margin: '0 16px' }} />
              
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  backgroundColor: currentStep >= 4 ? '#3b82f6' : '#e5e7eb',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '50%',
                  fontSize: '16px',
                  marginRight: '12px',
                  minWidth: '40px',
                  minHeight: '40px'
                }}>
                  5
                </div>
                <div>
                  <div style={{ fontSize: '14px', color: '#111827' }}>Schritt 5</div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>Anfrage abschicken</div>
                </div>
              </div>
            </div>
          </div>

          {/* Hauptinhalt */}
          <div style={{
            background: 'white',
            borderRadius: '12px',
            padding: '32px',
            border: '1px solid #e5e7eb',
            minHeight: '600px'
          }}>
            {currentStep === 0 && (
              <div>
                <h3 style={{ fontSize: '24px', color: '#111827', marginBottom: '8px' }}>
                  Kampagnen-Art wählen
                </h3>
                <div style={{ 
                  backgroundColor: '#f0f9ff', 
                  border: '1px solid #e0f2fe', 
                  borderRadius: '8px', 
                  padding: '16px', 
                  marginBottom: '32px' 
                }}>
                  <p style={{ fontSize: '14px', color: '#6b7280' }}>
                    Wählen Sie zwischen geteilten oder individuellen Kampagnen. Bei geteilten Kampagnen wird der Preis pro Kontakt automatisch auf alle teilnehmenden Brands aufgeteilt.
                  </p>
                </div>

                {/* Kampagnen-Modus Auswahl */}
                <div style={{ marginBottom: '48px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
                    {/* Geteilte Kampagne */}
                    <div
                      style={{
                        border: kampagnenModus === 'geteilt' ? '3px solid #10b981' : '2px solid #e5e7eb',
                        borderRadius: '16px',
                        padding: '24px',
                        backgroundColor: kampagnenModus === 'geteilt' ? '#f0fdf4' : 'white',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                      onClick={() => {
                        setKampagnenModus('geteilt');
                        setSelectedSharedFilter(null); // Reset selected filter
                        // Reset individual filters
                        setSelectedMarken([]);
                        setSelectedAlter([]);
                        setSelectedKundentyp('');
                        setSelectedRegionen([]);
                        setSelectedFahrzeugtyp([]);
                        setSelectedUnfallfrei('');
                        setSelectedHalterAlter('');
                      }}
                    >
                      {/* Günstig Badge */}
                      <div style={{
                        position: 'absolute',
                        top: '-10px',
                        right: '20px',
                        backgroundColor: '#10b981',
                        color: 'white',
                        padding: '6px 12px',
                        borderRadius: '20px',
                        fontSize: '12px',
                        fontWeight: '600'
                      }}>
                        Geteilte Kosten
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '16px' }}>
                        <div style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          backgroundColor: kampagnenModus === 'geteilt' ? '#10b981' : '#e5e7eb',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: '12px'
                        }}>
                          {kampagnenModus === 'geteilt' && (
                            <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'white' }} />
                          )}
                        </div>
                        <h5 style={{ fontSize: '18px', color: '#111827', fontWeight: '600' }}>
                          Geteilte Kampagne
                        </h5>
                      </div>
                      
                      <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '16px' }}>
                        Nutzen Sie vordefinierte Zielgruppen und teilen Sie die Kosten mit anderen Brands.
                      </p>

                      <ul style={{ fontSize: '13px', color: '#374151', paddingLeft: '20px', margin: 0 }}>
                        <li>Kosten werden auf alle Brands aufgeteilt</li>
                        <li>Automatische Preisreduktion je nach Teilnehmerzahl</li>
                        <li>Bewährte Filter-Kombination</li>
                      </ul>
                    </div>

                    {/* Individuelle Kampagne */}
                    <div
                      style={{
                        border: kampagnenModus === 'individuell' ? '3px solid #3b82f6' : '2px solid #e5e7eb',
                        borderRadius: '16px',
                        padding: '24px',
                        backgroundColor: kampagnenModus === 'individuell' ? '#f0f9ff' : 'white',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        position: 'relative'
                      }}
                      onClick={() => {
                        setKampagnenModus('individuell');
                        setSelectedSharedFilter(null); // Reset shared filter
                      }}
                    >
                      {/* Premium Badge */}
                      <div style={{
                        position: 'absolute',
                        top: '-10px',
                        right: '20px',
                        backgroundColor: '#3b82f6',
                        color: 'white',
                        padding: '6px 12px',
                        borderRadius: '20px',
                        fontSize: '12px',
                        fontWeight: '600'
                      }}>
                        Maßgeschneidert
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '16px' }}>
                        <div style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '50%',
                          backgroundColor: kampagnenModus === 'individuell' ? '#3b82f6' : '#e5e7eb',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: '12px'
                        }}>
                          {kampagnenModus === 'individuell' && (
                            <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'white' }} />
                          )}
                        </div>
                        <h5 style={{ fontSize: '18px', color: '#111827', fontWeight: '600' }}>
                          Individuelle Kampagne
                        </h5>
                      </div>
                      
                      <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '16px' }}>
                        Definieren Sie Ihre eigene, maßgeschneiderte Zielgruppe mit allen verfügbaren Filtern.
                      </p>

                      <ul style={{ fontSize: '13px', color: '#374151', paddingLeft: '20px', margin: 0 }}>
                        <li>Standard-Filter kostenlos</li>
                        <li>Geringer Streuverlust</li>
                        <li>Vollständige Kontrolle über Filter</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Geteilte Kampagne: Verfügbare Filter-Kombinationen */}
                {kampagnenModus === 'geteilt' && (
                  <div style={{ marginBottom: '48px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                      <h4 style={{ fontSize: '20px', color: '#111827', margin: 0 }}>
                        Verfügbare geteilte Zielgruppen
                      </h4>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {loadingSharedCampaigns && (
                          <span style={{ fontSize: '12px', color: '#6b7280' }}>Lädt...</span>
                        )}

                      </div>
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      {verfuegbareSharedFilter.map(function(filter) {
                        var isSelected = selectedSharedFilter === filter.id;
                        // Berechne die Ersparnis basierend auf der neuen Preislogik (Teilung durch Anzahl Brands)
                        var ersparnisProzent = Math.round((1 - (1 / Math.max(filter.teilnehmerAnzahl || 1, 1))) * 100);
                        return React.createElement('div', {
                          key: filter.id,
                          style: {
                            border: isSelected ? '3px solid #10b981' : '2px solid #e5e7eb',
                            borderRadius: '12px',
                            padding: '20px',
                            backgroundColor: isSelected ? '#f0fdf4' : 'white',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          },
                          onClick: function() {
                            setSelectedSharedFilter(selectedSharedFilter === filter.id ? null : filter.id);
                          },
                          onMouseEnter: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = '#f9fafb';
                              e.currentTarget.style.borderColor = '#9ca3af';
                              e.currentTarget.style.boxShadow = '0 8px 25px rgba(0, 0, 0, 0.15)';
                              e.currentTarget.style.opacity = '0.95';
                            }
                          },
                          onMouseLeave: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'white';
                              e.currentTarget.style.borderColor = '#e5e7eb';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.opacity = '1';
                            }
                          }
                        }, [
                          React.createElement('div', {
                            key: 'header',
                            style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }
                          }, [
                            React.createElement('div', {
                              key: 'left'
                            }, [
                              React.createElement('div', {
                                key: 'title-row',
                                style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }
                              }, [
                                React.createElement('h5', {
                                  key: 'title',
                                  style: { fontSize: '16px', color: '#111827', margin: 0 }
                                }, filter.titel || filter.beschreibung),

                              ]),
                              React.createElement('p', {
                                key: 'teilnehmer',
                                style: { fontSize: '13px', color: '#6b7280' }
                              }, 'Geteilt mit ' + (filter.teilnehmerAnzahl || 1) + ' anderen Brand' + ((filter.teilnehmerAnzahl || 1) === 1 ? '' : 's'))
                            ]),
                            React.createElement('div', {
                              key: 'right',
                              style: { textAlign: 'right' }
                            }, [
                              React.createElement('div', {
                                key: 'ersparnis',
                                style: { 
                                  fontSize: '16px', 
                                  color: '#10b981', 
                                  fontWeight: '700',
                                  marginBottom: '4px'
                                }
                              }, '-' + ersparnisProzent + '%'),
                              React.createElement('div', {
                                key: 'kontakte',
                                style: { fontSize: '14px', color: '#111827' }
                              }, formatNumber(filter.kontakte || 0) + ' Kontakte')
                            ])
                          ]),
                          React.createElement('div', {
                            key: 'details',
                            style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', fontSize: '13px' }
                          }, [
                            React.createElement('div', {
                              key: 'marken'
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { color: '#6b7280', marginBottom: '4px' }
                              }, 'Marken:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { color: '#111827' }
                              }, (filter.marken || []).join(', ') || 'Keine')
                            ]),
                            React.createElement('div', {
                              key: 'alter'
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { color: '#6b7280', marginBottom: '4px' }
                              }, 'Fahrzeugalter:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { color: '#111827' }
                              }, (filter.alter || []).join(', ') || 'Keine')
                            ]),
                            React.createElement('div', {
                              key: 'kundentyp'
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { color: '#6b7280', marginBottom: '4px' }
                              }, 'Kundentyp:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { color: '#111827' }
                              }, (filter.kundentyp === 'privat' ? 'Privatkunden' : filter.kundentyp === 'geschaeft' ? 'Geschäftskunden' : filter.kundentyp || 'Unbekannt'))
                            ]),
                            React.createElement('div', {
                              key: 'regionen'
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { color: '#6b7280', marginBottom: '4px' }
                              }, 'Regionen:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { color: '#111827' }
                              }, (filter.regionen || []).join(', ') || 'Alle')
                            ])
                          ])
                        ]);
                      })}
                    </div>
                  </div>
                )}

                {/* CTA Button */}
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  marginTop: '48px',
                  paddingTop: '24px',
                  borderTop: '1px solid #e5e7eb'
                }}>
                  <button
                    onClick={() => setPage('neue-kampagne')}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#6b7280',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '14px',
                      transition: 'all 0.2s ease',
                      cursor: 'pointer'
                    }}
                    onMouseEnter={function(e) {
                      e.currentTarget.style.backgroundColor = '#374151';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(107, 114, 128, 0.3)';
                    }}
                    onMouseLeave={function(e) {
                      e.currentTarget.style.backgroundColor = '#6b7280';
                      e.currentTarget.style.transform = 'translateY(0px)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    Zurück zur Übersicht
                  </button>
                  
                  <button
                    onClick={() => {
                      setCurrentStep(1);
                      window.scrollTo(0, 0);
                    }}
                    disabled={!kampagnenModus || (kampagnenModus === 'geteilt' && !selectedSharedFilter)}
                    style={{
                      padding: '14px 28px',
                      backgroundColor: (kampagnenModus && (kampagnenModus === 'individuell' || selectedSharedFilter)) ? '#3b82f6' : '#9ca3af',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '16px',
                      cursor: (kampagnenModus && (kampagnenModus === 'individuell' || selectedSharedFilter)) ? 'pointer' : 'not-allowed',
                      transition: 'all 0.2s ease',
                      border: 'none'
                    }}
                    onMouseEnter={function(e) {
                      if (kampagnenModus && (kampagnenModus === 'individuell' || selectedSharedFilter)) {
                        e.currentTarget.style.backgroundColor = '#2563eb';
                        e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                        e.currentTarget.style.opacity = '0.95';
                      }
                    }}
                    onMouseLeave={function(e) {
                      if (kampagnenModus && (kampagnenModus === 'individuell' || selectedSharedFilter)) {
                        e.currentTarget.style.backgroundColor = '#3b82f6';
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.opacity = '1';
                      }
                    }}
                  >
                    {kampagnenModus === 'geteilt' ? 'Weiter zu Werbeplatz' : 'Weiter zu Zielgruppe'}
                  </button>
                </div>
              </div>
            )}

            {currentStep === 1 && (
              <div>
                <h3 style={{ fontSize: '24px', color: '#111827', marginBottom: '8px' }}>
                  {kampagnenModus === 'geteilt' ? 'Zielgruppe bestätigen' : 'Zielgruppe definieren'}
                </h3>
                <div style={{ 
                  backgroundColor: '#f0f9ff', 
                  border: '1px solid #e0f2fe', 
                  borderRadius: '8px', 
                  padding: '16px', 
                  marginBottom: '32px' 
                }}>
                  <p style={{ fontSize: '14px', color: '#6b7280' }}>
                    {kampagnenModus === 'geteilt' ? 
                      'Ihre gewählte geteilte Zielgruppe ist unten aufgeführt. Fahren Sie mit der Werbeplatz-Auswahl fort.' :
                      'Wählen Sie Ihre gewünschte Zielgruppe aus. Jede Auswahl beeinflusst die Reichweite und den Preis.'}
                  </p>
                </div>

                {/* Geteilte Kampagne: Ausgewählte Zielgruppe anzeigen */}
                {kampagnenModus === 'geteilt' && selectedSharedFilter && (
                  <div style={{ marginBottom: '48px' }}>
                    {React.createElement(function() {
                      var filter = verfuegbareSharedFilter.find(function(f) { return f.id === selectedSharedFilter; });
                      if (!filter) return null;
                      
                      return React.createElement('div', {
                        style: {
                          border: '3px solid #10b981',
                          borderRadius: '12px',
                          padding: '24px',
                          backgroundColor: '#f0fdf4'
                        }
                      }, [
                        React.createElement('div', {
                          key: 'header',
                          style: { marginBottom: '16px' }
                        }, [
                          React.createElement('h4', {
                            key: 'title',
                            style: { fontSize: '18px', color: '#111827', marginBottom: '4px' }
                          }, 'Ihre ausgewählte Zielgruppe: ' + (filter.titel || filter.beschreibung)),
                          React.createElement('p', {
                            key: 'teilnehmer',
                            style: { fontSize: '14px', color: '#10b981' }
                          }, '-' + Math.round((1 - (1 / filter.teilnehmerAnzahl)) * 100) + '% Ersparnis | Geteilt mit ' + filter.teilnehmerAnzahl + ' anderen Brand' + (filter.teilnehmerAnzahl === 1 ? '' : 's'))
                        ]),
                        React.createElement('div', {
                          key: 'details',
                          style: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '24px' }
                        }, [
                          React.createElement('div', {
                            key: 'left'
                          }, [
                            React.createElement('div', {
                              key: 'marken',
                              style: { marginBottom: '12px' }
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                              }, 'Automarken:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { fontSize: '14px', color: '#111827' }
                              }, (filter.marken || []).join(', ') || 'Keine')
                            ]),
                            React.createElement('div', {
                              key: 'alter',
                              style: { marginBottom: '12px' }
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                              }, 'Fahrzeugalter:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { fontSize: '14px', color: '#111827' }
                              }, (filter.alter || []).join(', ') || 'Keine')
                            ])
                          ]),
                          React.createElement('div', {
                            key: 'right'
                          }, [
                            React.createElement('div', {
                              key: 'kundentyp',
                              style: { marginBottom: '12px' }
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                              }, 'Kundentyp:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { fontSize: '14px', color: '#111827' }
                              }, (filter.kundentyp === 'privat' ? 'Privatkunden' : filter.kundentyp === 'geschaeft' ? 'Geschäftskunden' : filter.kundentyp || 'Unbekannt'))
                            ]),
                            React.createElement('div', {
                              key: 'regionen',
                              style: { marginBottom: '12px' }
                            }, [
                              React.createElement('div', {
                                key: 'label',
                                style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                              }, 'Regionen:'),
                              React.createElement('div', {
                                key: 'value',
                                style: { fontSize: '14px', color: '#111827' }
                              }, (filter.regionen || []).join(', ') || 'Alle')
                            ])
                          ])
                        ])
                      ]);
                    })}
                  </div>
                )}

                {/* Individuelle Kampagne: Standard Filter-Auswahl */}
                {kampagnenModus === 'individuell' && (
                  <div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px' }}>
                  {/* Automarke */}
                  <div>
                    <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '16px' }}>
                      Automarke
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {[
                        { name: 'Mercedes', aufschlag: '+0,00 €' },
                        { name: 'VW', aufschlag: '+0,00 €' },
                        { name: 'Skoda', aufschlag: '+0,00 €' },
                        { name: 'Sonstige', aufschlag: '+0,00 €' }
                      ].map(function(marke) {
                        var isSelected = selectedMarken.indexOf(marke.name) !== -1;
                        var displayPrice = marke.aufschlag;
                        return React.createElement('div', {
                          key: marke.name,
                          style: {
                            border: isSelected ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                            borderRadius: '8px',
                            padding: '16px',
                            backgroundColor: isSelected ? '#f0f9ff' : 'white',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.2s ease'
                          },
                          onClick: function() { toggleMarke(marke.name); },
                          onMouseEnter: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = '#f8fafc';
                              e.currentTarget.style.borderColor = '#9ca3af';
                              e.currentTarget.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.15)';
                              e.currentTarget.style.opacity = '0.95';
                            }
                          },
                          onMouseLeave: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'white';
                              e.currentTarget.style.borderColor = '#e5e7eb';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.opacity = '1';
                            }
                          }
                        }, [
                          React.createElement('span', {
                            key: 'name',
                            style: { fontSize: '14px', color: '#111827' }
                          }, marke.name),
                          React.createElement('span', {
                            key: 'aufschlag',
                            style: { fontSize: '12px', color: '#6b7280' }
                          }, displayPrice)
                        ]);
                      })}
                    </div>
                  </div>

                  {/* Fahrzeugalter */}
                  <div>
                    <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '16px' }}>
                      Fahrzeugalter
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {[
                        { name: '0-3 Jahre', aufschlag: '+0,00 €' },
                        { name: '4-6 Jahre', aufschlag: '+0,00 €' },
                        { name: '7+ Jahre', aufschlag: '+0,00 €' }
                      ].map(function(altersgruppe) {
                        var isSelected = selectedAlter.indexOf(altersgruppe.name) !== -1;
                        var displayPrice = altersgruppe.aufschlag;
                        return React.createElement('div', {
                          key: altersgruppe.name,
                          style: {
                            border: isSelected ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                            borderRadius: '8px',
                            padding: '16px',
                            backgroundColor: isSelected ? '#f0f9ff' : 'white',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.2s ease'
                          },
                          onClick: function() { toggleAlter(altersgruppe.name); },
                          onMouseEnter: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = '#f8fafc';
                              e.currentTarget.style.borderColor = '#9ca3af';
                              e.currentTarget.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.15)';
                              e.currentTarget.style.opacity = '0.95';
                            }
                          },
                          onMouseLeave: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'white';
                              e.currentTarget.style.borderColor = '#e5e7eb';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.opacity = '1';
                            }
                          }
                        }, [
                          React.createElement('span', {
                            key: 'name',
                            style: { fontSize: '14px', color: '#111827' }
                          }, altersgruppe.name),
                          React.createElement('span', {
                            key: 'aufschlag',
                            style: { fontSize: '12px', color: '#6b7280' }
                          }, displayPrice)
                        ]);
                      })}
                    </div>
                  </div>

                  {/* Kundentyp */}
                  <div>
                    <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '16px' }}>
                      Kundentyp
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {[
                        { name: 'Privatkunden', value: 'privat', aufschlag: '+0,00 €' },
                        { name: 'Geschäftskunden', value: 'geschaeft', aufschlag: '+0,00 €' }
                      ].map(function(kundentyp) {
                        var isSelected = selectedKundentyp === kundentyp.value;
                        var displayPrice = kundentyp.aufschlag;
                        return React.createElement('div', {
                          key: kundentyp.value,
                          style: {
                            border: isSelected ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                            borderRadius: '8px',
                            padding: '16px',
                            backgroundColor: isSelected ? '#f0f9ff' : 'white',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.2s ease'
                          },
                          onClick: function() { 
                            setSelectedKundentyp(selectedKundentyp === kundentyp.value ? '' : kundentyp.value);
                          },
                          onMouseEnter: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = '#f8fafc';
                              e.currentTarget.style.borderColor = '#9ca3af';
                              e.currentTarget.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.15)';
                              e.currentTarget.style.opacity = '0.95';
                            }
                          },
                          onMouseLeave: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'white';
                              e.currentTarget.style.borderColor = '#e5e7eb';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.opacity = '1';
                            }
                          }
                        }, [
                          React.createElement('span', {
                            key: 'name',
                            style: { fontSize: '14px', color: '#111827' }
                          }, kundentyp.name),
                          React.createElement('span', {
                            key: 'aufschlag',
                            style: { fontSize: '12px', color: '#6b7280' }
                          }, displayPrice)
                        ]);
                      })}
                    </div>
                  </div>

                  {/* Region */}
                  <div>
                    <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '16px' }}>
                      Region
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {[
                        { name: 'Bayern', aufschlag: '+0,00 €' },
                        { name: 'Baden-Württemberg', aufschlag: '+0,00 €' },
                        { name: 'Nordrhein-Westfalen', aufschlag: '+0,00 €' },
                        { name: 'Niedersachsen', aufschlag: '+0,00 €' }
                      ].map(function(region) {
                        var isSelected = selectedRegionen.indexOf(region.name) !== -1;
                        var displayPrice = region.aufschlag;
                        return React.createElement('div', {
                          key: region.name,
                          style: {
                            border: isSelected ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                            borderRadius: '8px',
                            padding: '16px',
                            backgroundColor: isSelected ? '#f0f9ff' : 'white',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.2s ease'
                          },
                          onClick: function() { toggleRegion(region.name); },
                          onMouseEnter: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = '#f8fafc';
                              e.currentTarget.style.borderColor = '#9ca3af';
                              e.currentTarget.style.boxShadow = '0 6px 20px rgba(0, 0, 0, 0.15)';
                              e.currentTarget.style.opacity = '0.95';
                            }
                          },
                          onMouseLeave: function(e) {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'white';
                              e.currentTarget.style.borderColor = '#e5e7eb';
                              e.currentTarget.style.boxShadow = 'none';
                              e.currentTarget.style.opacity = '1';
                            }
                          }
                        }, [
                          React.createElement('span', {
                            key: 'name',
                            style: { fontSize: '14px', color: '#111827' }
                          }, region.name),
                          React.createElement('span', {
                            key: 'aufschlag',
                            style: { fontSize: '12px', color: '#6b7280' }
                          }, displayPrice)
                        ]);
                      })}
                    </div>
                  </div>
                </div>

                {/* Premium-Filter Bereich */}
                <div style={{
                  marginTop: '48px',
                  padding: '32px',
                  background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                  border: '2px solid #e2e8f0',
                  borderRadius: '16px',
                  position: 'relative'
                }}>
                  {/* Premium Badge */}
                  <div style={{
                    position: 'absolute',
                    top: '-12px',
                    left: '32px',
                    backgroundColor: '#fbbf24',
                    color: 'white',
                    padding: '6px 16px',
                    borderRadius: '20px',
                    fontSize: '12px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>
                    Premium Filter
                  </div>

                  <h4 style={{ 
                    fontSize: '20px', 
                    color: '#111827', 
                    marginBottom: '8px',
                    marginTop: '8px'
                  }}>
                    Premium-Zielgruppen-Filter
                  </h4>
                  <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '32px' }}>
                    Nutzen Sie erweiterte Filter für eine noch präzisere Zielgruppenansprache. Diese Filter haben Aufschläge.
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', marginBottom: '32px' }}>
                    {/* Fahrzeugtyp */}
                    <div>
                      <h5 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                        Fahrzeugtyp
                      </h5>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {[
                          { name: 'SUV', aufschlag: '+0,30 €' },
                          { name: 'Touring', aufschlag: '+0,30 €' },
                          { name: 'Limousine', aufschlag: '+0,30 €' },
                          { name: 'Coupé', aufschlag: '+0,30 €' },
                          { name: 'Kompakt', aufschlag: '+0,30 €' },
                          { name: 'Cabriolet', aufschlag: '+0,30 €' }
                        ].map(function(fahrzeugtyp) {
                          var isSelected = selectedFahrzeugtyp.indexOf(fahrzeugtyp.name) !== -1;
                          var showFreePrice = selectedFahrzeugtyp.length > 0 && !isSelected;
                          var displayPrice = showFreePrice ? '+0,00 €' : fahrzeugtyp.aufschlag;
                          return React.createElement('div', {
                            key: fahrzeugtyp.name,
                            style: {
                              border: isSelected ? '2px solid #fbbf24' : '1px solid #d1d5db',
                              borderRadius: '8px',
                              padding: '12px',
                              backgroundColor: isSelected ? '#fef3c7' : 'white',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: '13px',
                              transition: 'all 0.2s ease'
                            },
                            onClick: function() { toggleFahrzeugtyp(fahrzeugtyp.name); },
                            onMouseEnter: function(e) {
                              if (!isSelected) {
                                e.currentTarget.style.backgroundColor = '#fefbf0';
                                e.currentTarget.style.borderColor = '#d1a645';
                                e.currentTarget.style.boxShadow = '0 6px 20px rgba(251, 191, 36, 0.3)';
                                e.currentTarget.style.opacity = '0.95';
                              }
                            },
                            onMouseLeave: function(e) {
                              if (!isSelected) {
                                e.currentTarget.style.backgroundColor = 'white';
                                e.currentTarget.style.borderColor = '#d1d5db';
                                e.currentTarget.style.boxShadow = 'none';
                                e.currentTarget.style.opacity = '1';
                              }
                            }
                          }, [
                            React.createElement('span', {
                              key: 'name',
                              style: { fontSize: '13px', color: '#111827' }
                            }, fahrzeugtyp.name),
                            React.createElement('span', {
                              key: 'aufschlag',
                              style: { fontSize: '11px', color: '#fbbf24', fontWeight: '600' }
                            }, displayPrice)
                          ]);
                        })}
                      </div>
                    </div>

                    {/* Unfallfrei seit */}
                    <div>
                      <h5 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                        Unfallfrei seit
                      </h5>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {[
                          { name: '1 Jahr', value: '1jahr', aufschlag: '+0,25 €' },
                          { name: '3 Jahren', value: '3jahre', aufschlag: '+0,25 €' },
                          { name: '5 Jahren', value: '5jahre', aufschlag: '+0,25 €' },
                          { name: '10 Jahren', value: '10jahre', aufschlag: '+0,25 €' }
                        ].map(function(unfallzeit) {
                          var isSelected = selectedUnfallfrei === unfallzeit.value;
                          var showFreePrice = selectedUnfallfrei !== '' && !isSelected;
                          var displayPrice = showFreePrice ? '+0,00 €' : unfallzeit.aufschlag;
                          return React.createElement('div', {
                            key: unfallzeit.value,
                            style: {
                              border: isSelected ? '2px solid #fbbf24' : '1px solid #d1d5db',
                              borderRadius: '8px',
                              padding: '12px',
                              backgroundColor: isSelected ? '#fef3c7' : 'white',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            },
                            onClick: function() { 
                              setSelectedUnfallfrei(selectedUnfallfrei === unfallzeit.value ? '' : unfallzeit.value);
                            }
                          }, [
                            React.createElement('span', {
                              key: 'name',
                              style: { fontSize: '13px', color: '#111827' }
                            }, unfallzeit.name),
                            React.createElement('span', {
                              key: 'aufschlag',
                              style: { fontSize: '11px', color: '#fbbf24', fontWeight: '600' }
                            }, displayPrice)
                          ]);
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Alter der FahrzeughalterIn - zweite Reihe */}
                  <div>
                    <h5 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                      Alter der FahrzeughalterIn
                    </h5>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {[
                        { name: '18-25 Jahre', value: '18-25', aufschlag: '+0,20 €' },
                        { name: '25-35 Jahre', value: '25-35', aufschlag: '+0,20 €' },
                        { name: '35-60 Jahre', value: '35-60', aufschlag: '+0,20 €' },
                        { name: '60+ Jahre', value: '60+', aufschlag: '+0,20 €' }
                      ].map(function(altersgruppe) {
                        var isSelected = selectedHalterAlter === altersgruppe.value;
                        var showFreePrice = selectedHalterAlter !== '' && !isSelected;
                        var displayPrice = showFreePrice ? '+0,00 €' : altersgruppe.aufschlag;
                        return React.createElement('div', {
                          key: altersgruppe.value,
                          style: {
                            border: isSelected ? '2px solid #fbbf24' : '1px solid #d1d5db',
                            borderRadius: '8px',
                            padding: '12px',
                            backgroundColor: isSelected ? '#fef3c7' : 'white',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          },
                          onClick: function() { 
                            setSelectedHalterAlter(selectedHalterAlter === altersgruppe.value ? '' : altersgruppe.value);
                          }
                        }, [
                          React.createElement('span', {
                            key: 'name',
                            style: { fontSize: '13px', color: '#111827' }
                          }, altersgruppe.name),
                          React.createElement('span', {
                            key: 'aufschlag',
                            style: { fontSize: '11px', color: '#fbbf24', fontWeight: '600' }
                          }, displayPrice)
                        ]);
                      })}
                    </div>
                  </div>
                </div>

                    {/* CTA Button */}
                    <div style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      marginTop: '48px',
                      paddingTop: '24px',
                      borderTop: '1px solid #e5e7eb'
                    }}>
                      <button
                        onClick={() => {
                          setCurrentStep(0);
                          window.scrollTo(0, 0);
                        }}
                        style={{
                          padding: '12px 24px',
                          backgroundColor: '#6b7280',
                          color: 'white',
                          borderRadius: '8px',
                          fontSize: '14px'
                        }}
                      >
                        Zurück zu Kampagnen-Art
                      </button>
                      
                      <button
                        onClick={() => {
                          setCurrentStep(2);
                          window.scrollTo(0, 0);
                        }}
                        style={{
                          padding: '14px 28px',
                          backgroundColor: '#3b82f6',
                          color: 'white',
                          borderRadius: '8px',
                          fontSize: '16px',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          border: 'none'
                        }}
                        onMouseEnter={function(e) {
                          e.currentTarget.style.backgroundColor = '#2563eb';
                          e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                          e.currentTarget.style.opacity = '0.95';
                        }}
                        onMouseLeave={function(e) {
                          e.currentTarget.style.backgroundColor = '#3b82f6';
                          e.currentTarget.style.boxShadow = 'none';
                          e.currentTarget.style.opacity = '1';
                        }}
                      >
                        Weiter zu Werbeplatz auswählen
                      </button>
                    </div>
                  </div>
                )}

                {/* CTA Button für geteilte Kampagne */}
                {kampagnenModus === 'geteilt' && (
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    marginTop: '48px',
                    paddingTop: '24px',
                    borderTop: '1px solid #e5e7eb'
                  }}>
                    <button
                      onClick={() => {
                        setCurrentStep(0);
                        window.scrollTo(0, 0);
                      }}
                      style={{
                        padding: '12px 24px',
                        backgroundColor: '#6b7280',
                        color: 'white',
                        borderRadius: '8px',
                        fontSize: '14px'
                      }}
                    >
                      Zurück zu Kampagnen-Art
                    </button>
                    
                    <button
                      onClick={() => {
                        setCurrentStep(2);
                        window.scrollTo(0, 0);
                      }}
                      style={{
                        padding: '14px 28px',
                        backgroundColor: '#3b82f6',
                        color: 'white',
                        borderRadius: '8px',
                        fontSize: '16px',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        border: 'none'
                      }}
                      onMouseEnter={function(e) {
                        e.currentTarget.style.backgroundColor = '#2563eb';
                        e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                        e.currentTarget.style.opacity = '0.95';
                      }}
                      onMouseLeave={function(e) {
                        e.currentTarget.style.backgroundColor = '#3b82f6';
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.opacity = '1';
                      }}
                    >
                      Weiter zu Werbeplatz auswählen
                    </button>
                  </div>
                )}
              </div>
            )}

            {currentStep === 2 && (
              <div>
                <h3 style={{ fontSize: '24px', color: '#111827', marginBottom: '8px' }}>
                  Werbeplatz auswählen
                </h3>
                <div style={{ 
                  backgroundColor: '#f0f9ff', 
                  border: '1px solid #e0f2fe', 
                  borderRadius: '8px', 
                  padding: '16px', 
                  marginBottom: '32px' 
                }}>
                  <p style={{ fontSize: '14px', color: '#6b7280' }}>
                    Wählen Sie Ihre gewünschte Platzierung im PRND-Magazin. Die Vorschau zeigt Ihnen die Position und Größe Ihrer Anzeige.
                  </p>
                </div>

                {/* Prospekt-Mockup */}
                <div style={{
                  backgroundColor: '#f8fafc',
                  borderRadius: '12px',
                  padding: '40px',
                  border: '1px solid #e5e7eb',
                  marginBottom: '32px'
                }}>
                  <div style={{
                    maxWidth: '648px',
                    margin: '0 auto'
                  }}>
                    {/* Obere Reihe - Premium und Standard */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: '1fr 1fr', 
                      gap: '24px',
                      marginBottom: '24px'
                    }}>
                      {/* Premium */}
                      <div style={{
                        width: '300px',
                        height: '400px',
                        backgroundColor: 'white',
                        borderRadius: '8px',
                        border: '2px solid #e5e7eb',
                        position: 'relative',
                        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                      }}>
                        {/* Header */}
                        <div style={{
                          padding: '16px',
                          borderBottom: '1px solid #e5e7eb',
                          backgroundColor: '#f8fafc',
                          borderRadius: '6px 6px 0 0'
                        }}>
                          <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827' }}>PRND MAGAZIN</div>
                          <div style={{ fontSize: '12px', color: '#6b7280' }}>Ausgabe 09/25</div>
                        </div>

                        {/* Premium-Platzierung (Ganze Seite) */}
                        <div
                          style={{
                            position: 'absolute',
                            top: '90px',
                            left: '15px',
                            right: '15px',
                            bottom: '15px',
                            backgroundColor: selectedPlacement === 'premium' ? '#dbeafe' : '#f1f5f9',
                            border: selectedPlacement === 'premium' ? '3px solid #3b82f6' : '2px dashed #cbd5e1',
                            borderRadius: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                          onClick={() => setSelectedPlacement(selectedPlacement === 'premium' ? '' : 'premium')}
                        >

                          
                          <div style={{
                            fontSize: '14px',
                            color: selectedPlacement === 'premium' ? '#1e40af' : '#64748b',
                            textAlign: 'center',
                            fontWeight: '600'
                          }}>
                            Premium-Platzierung
                          </div>
                        </div>
                      </div>

                      {/* Standard */}
                      <div style={{
                        width: '300px',
                        height: '400px',
                        backgroundColor: 'white',
                        borderRadius: '8px',
                        border: '2px solid #e5e7eb',
                        position: 'relative',
                        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                      }}>
                        {/* Header */}
                        <div style={{
                          padding: '16px',
                          borderBottom: '1px solid #e5e7eb',
                          backgroundColor: '#f8fafc',
                          borderRadius: '6px 6px 0 0'
                        }}>
                          <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827' }}>PRND MAGAZIN</div>
                          <div style={{ fontSize: '12px', color: '#6b7280' }}>Ausgabe 09/25</div>
                        </div>

                        {/* Standard-Platzierung (Unterer Bereich) */}
                        <div
                          style={{
                            position: 'absolute',
                            bottom: '15px',
                            left: '20px',
                            right: '20px',
                            height: '110px',
                            backgroundColor: selectedPlacement === 'standard' ? '#dcfce7' : '#f1f5f9',
                            border: selectedPlacement === 'standard' ? '3px solid #10b981' : '2px dashed #cbd5e1',
                            borderRadius: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                          onClick={() => setSelectedPlacement(selectedPlacement === 'standard' ? '' : 'standard')}
                        >

                          
                          <div style={{
                            fontSize: '12px',
                            color: selectedPlacement === 'standard' ? '#065f46' : '#64748b',
                            textAlign: 'center',
                            fontWeight: '600'
                          }}>
                            Standard-Platzierung
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Expandierende Details für Premium/Standard zwischen oberer und unterer Reihe */}
                    {(selectedPlacement === 'premium' || selectedPlacement === 'standard') && (
                      <div style={{
                        backgroundColor: 'white',
                        border: '2px solid #9ca3af',
                        borderRadius: '12px',
                        padding: '24px',
                        position: 'relative',
                        boxShadow: '0 8px 25px rgba(0, 0, 0, 0.15)',
                        animation: 'slideDown 0.3s ease-out',
                        marginBottom: '24px'
                      }}>
                        {/* Pfeil nach oben zum entsprechenden Magazin */}
                        <div style={{
                          position: 'absolute',
                          top: '-12px',
                          left: selectedPlacement === 'premium' ? '25%' : '75%',
                          transform: 'translateX(-50%)',
                          width: 0,
                          height: 0,
                          borderLeft: '12px solid transparent',
                          borderRight: '12px solid transparent',
                          borderBottom: '12px solid #9ca3af'
                        }} />

                        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '32px', alignItems: 'center' }}>
                          {/* Eigenschaften */}
                          <div>
                            <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '14px', fontWeight: '600' }}>
                              {selectedPlacement === 'premium' ? 'Premium-Platzierung' : 'Standard-Platzierung'}
                            </h4>
                            <ul style={{ 
                              fontSize: '13px', 
                              color: '#374151', 
                              paddingLeft: '18px', 
                              margin: 0,
                              lineHeight: '1.5'
                            }}>
                              {selectedPlacement === 'premium' ? (
                                <>
                                  <li>Ganze Seite für maximale Aufmerksamkeit</li>
                                  <li>Hohe Sichtbarkeit durch Vollformat</li>
                                  <li>Redaktionell eingebettet für Glaubwürdigkeit</li>
                                  <li>Perfekt für Produktlaunches und Markenaufbau</li>
                                </>
                              ) : (
                                <>
                                  <li>1/3 Seite im unteren Seitenbereich</li>
                                  <li>Ausgewogenes Preis-Leistungs-Verhältnis</li>
                                  <li>Solide Sichtbarkeit ohne Überwältigung</li>
                                  <li>Ideal für regelmäßige Kampagnen</li>
                                </>
                              )}
                            </ul>
                          </div>

                          {/* Preis-Info */}
                          <div style={{
                            textAlign: 'center',
                            padding: '20px',
                            backgroundColor: selectedPlacement === 'premium' ? '#f0f9ff' : '#f0fdf4',
                            borderRadius: '12px',
                            border: '1px solid #e5e7eb'
                          }}>
                            <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px' }}>
                              Zusatzkosten
                            </div>
                            <div style={{ 
                              fontSize: '24px', 
                              fontWeight: '700',
                              color: selectedPlacement === 'premium' ? '#1e40af' : '#065f46',
                              marginBottom: '6px'
                            }}>
                              {selectedPlacement === 'premium' ? '+0,40 €' : '+0,20 €'}
                            </div>
                            <div style={{ fontSize: '12px', color: '#6b7280' }}>
                              pro Kontakt
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Untere Reihe - Sidebar und Header-Banner */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: '1fr 1fr', 
                      gap: '24px'
                    }}>
                      {/* Sidebar */}
                      <div style={{
                        width: '300px',
                        height: '400px',
                        backgroundColor: 'white',
                        borderRadius: '8px',
                        border: '2px solid #e5e7eb',
                        position: 'relative',
                        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                      }}>
                        {/* Header */}
                        <div style={{
                          padding: '16px',
                          borderBottom: '1px solid #e5e7eb',
                          backgroundColor: '#f8fafc',
                          borderRadius: '6px 6px 0 0'
                        }}>
                          <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827' }}>PRND MAGAZIN</div>
                          <div style={{ fontSize: '12px', color: '#6b7280' }}>Ausgabe 09/25</div>
                        </div>

                        {/* Seitlicher Banner (Rechts, kürzer mit Abstand zum Header) */}
                        <div
                          style={{
                            position: 'absolute',
                            top: '90px',
                            right: '15px',
                            bottom: '15px',
                            width: '60px',
                            backgroundColor: selectedPlacement === 'sidebar' ? '#fef3c7' : '#f1f5f9',
                            border: selectedPlacement === 'sidebar' ? '3px solid #f59e0b' : '2px dashed #cbd5e1',
                            borderRadius: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease'
                          }}
                          onClick={() => setSelectedPlacement(selectedPlacement === 'sidebar' ? '' : 'sidebar')}
                        >

                          
                          <div style={{
                            fontSize: '10px',
                            color: selectedPlacement === 'sidebar' ? '#92400e' : '#64748b',
                            textAlign: 'center',
                            fontWeight: '600',
                            writingMode: 'vertical-rl',
                            textOrientation: 'mixed'
                          }}>
                            Seitliche Platzierung
                          </div>
                        </div>
                      </div>

                      {/* Header-Banner */}
                      <div style={{
                        width: '300px',
                        height: '400px',
                        backgroundColor: 'white',
                        borderRadius: '8px',
                        border: '2px solid #e5e7eb',
                        position: 'relative',
                        boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)'
                      }}>
                        {/* Header */}
                        <div style={{
                          padding: '16px',
                          borderBottom: '1px solid #e5e7eb',
                          backgroundColor: '#f8fafc',
                          borderRadius: '6px 6px 0 0'
                        }}>
                          <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827' }}>PRND MAGAZIN</div>
                          <div style={{ fontSize: '12px', color: '#6b7280' }}>Ausgabe 09/25</div>
                        </div>

                        {/* Header-Banner (Oberer Bereich) */}
                        <div
                          style={{
                            position: 'absolute',
                            bottom: '15px',
                            left: '20px',
                            right: '20px',
                            height: '100px',
                            display: 'flex',
                            gap: '8px'
                          }}
                        >

                          
                          {/* Geteilte Platzierung 1 */}
                          <div
                            style={{
                              flex: 1,
                              backgroundColor: selectedPlacement === 'header-1' ? '#f3e8ff' : (selectedPlacement && selectedPlacement.startsWith('header-') ? '#f8f9fa' : '#f1f5f9'),
                              border: selectedPlacement === 'header-1' ? '3px solid #8b5cf6' : '2px dashed #cbd5e1',
                              borderRadius: '6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease',
                              opacity: selectedPlacement && selectedPlacement !== 'header-1' && selectedPlacement.startsWith('header-') ? 0.4 : 1
                            }}
                            onClick={() => setSelectedPlacement(selectedPlacement === 'header-1' ? '' : 'header-1')}
                          >
                            <div style={{
                              fontSize: '8px',
                              color: selectedPlacement === 'header-1' ? '#581c87' : '#64748b',
                              textAlign: 'center',
                              fontWeight: '600'
                            }}>
                              Geteilte Platzierung
                            </div>
                          </div>
                          
                          {/* Geteilte Platzierung 2 */}
                          <div
                            style={{
                              flex: 1,
                              backgroundColor: selectedPlacement === 'header-2' ? '#f3e8ff' : (selectedPlacement && selectedPlacement.startsWith('header-') ? '#f8f9fa' : '#f1f5f9'),
                              border: selectedPlacement === 'header-2' ? '3px solid #8b5cf6' : '2px dashed #cbd5e1',
                              borderRadius: '6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease',
                              opacity: selectedPlacement && selectedPlacement !== 'header-2' && selectedPlacement.startsWith('header-') ? 0.4 : 1
                            }}
                            onClick={() => setSelectedPlacement(selectedPlacement === 'header-2' ? '' : 'header-2')}
                          >
                            <div style={{
                              fontSize: '8px',
                              color: selectedPlacement === 'header-2' ? '#581c87' : '#64748b',
                              textAlign: 'center',
                              fontWeight: '600'
                            }}>
                              Geteilte Platzierung
                            </div>
                          </div>
                          
                          {/* Geteilte Platzierung 3 */}
                          <div
                            style={{
                              flex: 1,
                              backgroundColor: selectedPlacement === 'header-3' ? '#f3e8ff' : (selectedPlacement && selectedPlacement.startsWith('header-') ? '#f8f9fa' : '#f1f5f9'),
                              border: selectedPlacement === 'header-3' ? '3px solid #8b5cf6' : '2px dashed #cbd5e1',
                              borderRadius: '6px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease',
                              opacity: selectedPlacement && selectedPlacement !== 'header-3' && selectedPlacement.startsWith('header-') ? 0.4 : 1
                            }}
                            onClick={() => setSelectedPlacement(selectedPlacement === 'header-3' ? '' : 'header-3')}
                          >
                            <div style={{
                              fontSize: '8px',
                              color: selectedPlacement === 'header-3' ? '#581c87' : '#64748b',
                              textAlign: 'center',
                              fontWeight: '600'
                            }}>
                              Geteilte Platzierung
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Expandierende Details für Sidebar und Header-Banner am Ende */}
                    {(selectedPlacement === 'sidebar' || selectedPlacement.startsWith('header-')) && (
                      <div style={{
                        backgroundColor: 'white',
                        border: '2px solid #9ca3af',
                        borderRadius: '12px',
                        padding: '24px',
                        position: 'relative',
                        boxShadow: '0 8px 25px rgba(0, 0, 0, 0.15)',
                        animation: 'slideDown 0.3s ease-out',
                        marginTop: '24px'
                      }}>
                        {/* Pfeil nach oben zum entsprechenden Magazin */}
                        <div style={{
                          position: 'absolute',
                          top: '-12px',
                          left: selectedPlacement === 'sidebar' ? '25%' : '75%',
                          transform: 'translateX(-50%)',
                          width: 0,
                          height: 0,
                          borderLeft: '12px solid transparent',
                          borderRight: '12px solid transparent',
                          borderBottom: '12px solid #9ca3af'
                        }} />

                        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '32px', alignItems: 'center' }}>
                          {/* Eigenschaften */}
                          <div>
                            <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '14px', fontWeight: '600' }}>
                              {selectedPlacement === 'sidebar' ? 'Seitliche Platzierung' :
                               selectedPlacement === 'header-1' ? 'Geteilte Platzierung' :
                               selectedPlacement === 'header-2' ? 'Geteilte Platzierung' :
                               selectedPlacement === 'header-3' ? 'Geteilte Platzierung' : 'Platzierung'}
                            </h4>
                            <ul style={{ 
                              fontSize: '13px', 
                              color: '#374151', 
                              paddingLeft: '18px', 
                              margin: 0,
                              lineHeight: '1.5'
                            }}>
                              {selectedPlacement === 'sidebar' ? (
                                <>
                                  <li>Schmaler vertikaler Banner</li>
                                  <li>Seitlich platziert für permanente Präsenz</li>
                                  <li>Kostengünstige Option mit kontinuierlicher Sichtbarkeit</li>
                                  <li>Perfekt für Serviceangebote und Kontaktdaten</li>
                                </>
                              ) : (
                                <>
                                  <li>Kompaktes Format im unteren Seitenbereich</li>
                                  <li>Kostenfreie Platzierung als Mehrwert</li>
                                  <li>Ideal für kleine Anzeigen und Zusatzinformationen</li>
                                  <li>Perfekt für Kontaktdaten oder kurze Botschaften</li>
                                </>
                              )}
                            </ul>
                          </div>

                          {/* Preis-Info */}
                          <div style={{
                            textAlign: 'center',
                            padding: '20px',
                            backgroundColor: selectedPlacement === 'sidebar' ? '#fffbeb' : '#faf5ff',
                            borderRadius: '12px',
                            border: '1px solid #e5e7eb'
                          }}>
                            <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '6px' }}>
                              Zusatzkosten
                            </div>
                            <div style={{ 
                              fontSize: '24px', 
                              fontWeight: '700',
                              color: selectedPlacement === 'sidebar' ? '#92400e' : '#581c87',
                              marginBottom: '6px'
                            }}>
                              {selectedPlacement === 'sidebar' ? '+0,15 €' : '+0,00 €'}
                            </div>
                            <div style={{ fontSize: '12px', color: '#6b7280' }}>
                              pro Kontakt
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* CSS Animation für slideDown Effect */}
                <style>{`
                  @keyframes slideDown {
                    from {
                      opacity: 0;
                      transform: translateY(-20px);
                    }
                    to {
                      opacity: 1;
                      transform: translateY(0);
                    }
                  }
                `}</style>

                {/* CTA Buttons */}
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  marginTop: '48px',
                  paddingTop: '24px',
                  borderTop: '1px solid #e5e7eb'
                }}>
                  <button
                    onClick={() => {
                      setCurrentStep(1);
                      window.scrollTo(0, 0);
                    }}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#6b7280',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '14px'
                    }}
                  >
                    Zurück zu Zielgruppe
                  </button>
                  
                  <button
                    onClick={() => {
                      setCurrentStep(3);
                      window.scrollTo(0, 0);
                    }}
                    disabled={!selectedPlacement}
                    style={{
                      padding: '14px 28px',
                      backgroundColor: selectedPlacement ? '#3b82f6' : '#9ca3af',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '16px',
                      cursor: selectedPlacement ? 'pointer' : 'not-allowed',
                      transition: 'all 0.2s ease',
                      border: 'none'
                    }}
                    onMouseEnter={function(e) {
                      if (selectedPlacement) {
                        e.currentTarget.style.backgroundColor = '#2563eb';
                        e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                        e.currentTarget.style.opacity = '0.95';
                      }
                    }}
                    onMouseLeave={function(e) {
                      if (selectedPlacement) {
                        e.currentTarget.style.backgroundColor = '#3b82f6';
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.opacity = '1';
                      }
                    }}
                  >
                    Weiter zu Persönliche Daten
                  </button>
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div>
                <h3 style={{ fontSize: '24px', color: '#111827', marginBottom: '8px' }}>
                  Persönliche Daten
                </h3>
                <div style={{ 
                  backgroundColor: '#f0f9ff', 
                  border: '1px solid #e0f2fe', 
                  borderRadius: '8px', 
                  padding: '16px', 
                  marginBottom: '32px' 
                }}>
                  <p style={{ fontSize: '14px', color: '#6b7280' }}>
                    Bitte geben Sie Ihre Kontaktdaten ein, damit wir Ihnen ein individuelles Angebot erstellen können.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', marginBottom: '32px' }}>
                  {/* Ansprechpartner */}
                  <div>
                    <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '24px' }}>
                      Ansprechpartner
                    </h4>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                          Vorname *
                        </label>
                        <input
                          type="text"
                          placeholder="Max"
                          value={personalData.vorname}
                          onChange={(e) => setPersonalData({...personalData, vorname: e.target.value})}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            fontSize: '14px',
                            outline: 'none',
                            position: 'relative',
                            zIndex: 1
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#3b82f6';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#d1d5db';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        />
                      </div>
                      
                      <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                          Nachname *
                        </label>
                        <input
                          type="text"
                          placeholder="Mustermann"
                          value={personalData.nachname}
                          onChange={(e) => setPersonalData({...personalData, nachname: e.target.value})}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            fontSize: '14px',
                            outline: 'none',
                            position: 'relative',
                            zIndex: 1
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#3b82f6';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#d1d5db';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        />
                      </div>
                      
                      <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                          Position
                        </label>
                        <input
                          type="text"
                          placeholder="Marketing Manager"
                          value={personalData.position}
                          onChange={(e) => setPersonalData({...personalData, position: e.target.value})}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            fontSize: '14px',
                            outline: 'none',
                            position: 'relative',
                            zIndex: 1
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#3b82f6';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#d1d5db';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Unternehmen */}
                  <div>
                    <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '24px' }}>
                      Unternehmen
                    </h4>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                          Firmenname *
                        </label>
                        <input
                          type="text"
                          placeholder="Musterfirma GmbH"
                          value={personalData.firmenname}
                          onChange={(e) => setPersonalData({...personalData, firmenname: e.target.value})}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            fontSize: '14px',
                            outline: 'none',
                            position: 'relative',
                            zIndex: 1
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#3b82f6';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#d1d5db';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        />
                      </div>
                      
                      <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                          Branche
                        </label>
                        <select
                          value={personalData.branche}
                          onChange={(e) => setPersonalData({...personalData, branche: e.target.value})}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            fontSize: '14px',
                            backgroundColor: 'white',
                            outline: 'none',
                            position: 'relative',
                            zIndex: 1
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#3b82f6';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#d1d5db';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        >
                          <option value="">Branche wählen</option>
                          <option value="automotive">Automotive</option>
                          <option value="versicherung">Versicherung</option>
                          <option value="finanzdienstleistung">Finanzdienstleistung</option>
                          <option value="handel">Handel</option>
                          <option value="dienstleistung">Dienstleistung</option>
                          <option value="technologie">Technologie</option>
                          <option value="sonstige">Sonstige</option>
                        </select>
                      </div>
                      
                      <div>
                        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                          Website
                        </label>
                        <input
                          type="url"
                          placeholder="https://www.beispiel.de"
                          value={personalData.website}
                          onChange={(e) => setPersonalData({...personalData, website: e.target.value})}
                          style={{
                            width: '100%',
                            padding: '12px 16px',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            fontSize: '14px',
                            outline: 'none',
                            position: 'relative',
                            zIndex: 1
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.borderColor = '#3b82f6';
                            e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.borderColor = '#d1d5db';
                            e.currentTarget.style.boxShadow = 'none';
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Kontaktdaten */}
                <div style={{ marginBottom: '32px' }}>
                  <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '24px' }}>
                    Kontaktdaten
                  </h4>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                        E-Mail-Adresse *
                      </label>
                      <input
                        type="email"
                        placeholder="max.mustermann@beispiel.de"
                        value={personalData.email}
                        onChange={(e) => setPersonalData({...personalData, email: e.target.value})}
                        style={{
                          width: '100%',
                          padding: '12px 16px',
                          border: '1px solid #d1d5db',
                          borderRadius: '8px',
                          fontSize: '14px',
                          outline: 'none',
                          position: 'relative',
                          zIndex: 1
                        }}
                        onFocus={(e) => {
                          e.currentTarget.style.borderColor = '#3b82f6';
                          e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                        }}
                        onBlur={(e) => {
                          e.currentTarget.style.borderColor = '#d1d5db';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                      />
                    </div>
                    
                    <div>
                      <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                        Telefonnummer
                      </label>
                      <input
                        type="tel"
                        placeholder="+49 123 456789"
                        value={personalData.telefon}
                        onChange={(e) => setPersonalData({...personalData, telefon: e.target.value})}
                        style={{
                          width: '100%',
                          padding: '12px 16px',
                          border: '1px solid #d1d5db',
                          borderRadius: '8px',
                          fontSize: '14px',
                          outline: 'none',
                          position: 'relative',
                          zIndex: 1
                        }}
                        onFocus={(e) => {
                          e.currentTarget.style.borderColor = '#3b82f6';
                          e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                        }}
                        onBlur={(e) => {
                          e.currentTarget.style.borderColor = '#d1d5db';
                          e.currentTarget.style.boxShadow = 'none';
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Zusätzliche Informationen */}
                <div style={{ marginBottom: '48px' }}>
                  <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '24px' }}>
                    Zusätzliche Informationen
                  </h4>
                  
                  <div>
                    <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151' }}>
                      Besondere Wünsche oder Anmerkungen
                    </label>
                    <textarea
                      placeholder="Hier können Sie zusätzliche Informationen zu Ihrer Kampagne oder spezielle Wünsche eingeben..."
                      rows="4"
                      value={personalData.zusatzinfos}
                      onChange={(e) => setPersonalData({...personalData, zusatzinfos: e.target.value})}
                      style={{
                        width: '100%',
                        padding: '12px 16px',
                        border: '1px solid #d1d5db',
                        borderRadius: '8px',
                        fontSize: '14px',
                        resize: 'vertical',
                        outline: 'none',
                        position: 'relative',
                        zIndex: 1
                      }}
                      onFocus={(e) => {
                        e.currentTarget.style.borderColor = '#3b82f6';
                        e.currentTarget.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }}
                      onBlur={(e) => {
                        e.currentTarget.style.borderColor = '#d1d5db';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    />
                  </div>
                </div>

                {/* CTA Buttons */}
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  paddingTop: '24px',
                  borderTop: '1px solid #e5e7eb'
                }}>
                  <button
                    onClick={() => {
                      setCurrentStep(2);
                      window.scrollTo(0, 0);
                    }}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#6b7280',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '14px'
                    }}
                  >
                    Zurück zu Werbeplatz
                  </button>
                  
                  <button
                    onClick={() => {
                      setCurrentStep(4);
                      window.scrollTo(0, 0);
                    }}
                    style={{
                      padding: '14px 28px',
                      backgroundColor: '#3b82f6',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '16px',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      border: 'none'
                    }}
                    onMouseEnter={function(e) {
                      e.currentTarget.style.backgroundColor = '#2563eb';
                      e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                      e.currentTarget.style.opacity = '0.95';
                    }}
                    onMouseLeave={function(e) {
                      e.currentTarget.style.backgroundColor = '#3b82f6';
                      e.currentTarget.style.boxShadow = 'none';
                      e.currentTarget.style.opacity = '1';
                    }}
                  >
                    Weiter zu Anfrage abschicken
                  </button>
                </div>
              </div>
            )}

            {currentStep === 4 && (
              <div>
                <h3 style={{ fontSize: '24px', color: '#111827', marginBottom: '8px' }}>
                  Anfrage abschicken
                </h3>
                <div style={{ 
                  backgroundColor: '#f0fdf4', 
                  border: '1px solid #bbf7d0', 
                  borderRadius: '8px', 
                  padding: '16px', 
                  marginBottom: '32px' 
                }}>
                  <p style={{ fontSize: '14px', color: '#166534' }}>
                    Überprüfen Sie Ihre Angaben und senden Sie Ihre Kampagnen-Anfrage ab. Wir melden uns innerhalb von 24 Stunden bei Ihnen.
                  </p>
                </div>

                {/* Zusammenfassung */}
                <div style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '32px',
                  marginBottom: '32px'
                }}>
                  <h4 style={{ fontSize: '20px', color: '#111827', marginBottom: '24px' }}>
                    Zusammenfassung Ihrer Kampagne
                  </h4>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px' }}>
                    {/* Kampagnen-Details */}
                    <div>
                      <h5 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                        Kampagnen-Details
                      </h5>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '14px', color: '#6b7280' }}>Kampagne:</span>
                          <span style={{ fontSize: '14px', color: '#111827', fontWeight: '500' }}>{campaignName}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '14px', color: '#6b7280' }}>Reichweite:</span>
                          <span style={{ fontSize: '14px', color: '#111827', fontWeight: '500' }}>{formatNumber(aktuelleKontakte)} Kontakte</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '14px', color: '#6b7280' }}>Preis pro Kontakt:</span>
                          <span style={{ fontSize: '14px', color: '#111827', fontWeight: '500' }}>{formatPrice(aktuellerPreis)} €</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '12px', borderTop: '1px solid #e5e7eb' }}>
                          <span style={{ fontSize: '16px', color: '#111827', fontWeight: '600' }}>Gesamtkosten:</span>
                          <span style={{ fontSize: '16px', color: '#10b981', fontWeight: '700' }}>{formatNumber(gesamtkosten)} €</span>
                        </div>
                      </div>
                    </div>

                    {/* Platzierung */}
                    <div>
                      <h5 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                        Gewählte Platzierung
                      </h5>
                      <div style={{
                        padding: '16px',
                        backgroundColor: 'white',
                        borderRadius: '8px',
                        border: '1px solid #e5e7eb'
                      }}>
                        <div style={{ fontSize: '14px', color: '#111827', fontWeight: '500', marginBottom: '4px' }}>
                          {selectedPlacement === 'premium' ? 'Premium-Platzierung (ganze Seite)' : 
                           selectedPlacement === 'standard' ? 'Standard-Platzierung (1/3 Seite)' :
                           selectedPlacement === 'sidebar' ? 'Seitliche Platzierung' :
                           selectedPlacement.startsWith('header-') ? 'Geteilte Platzierung' : 'Keine Platzierung gewählt'}
                        </div>
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>
                          {selectedPlacement === 'premium' ? 'Maximale Aufmerksamkeit durch Vollformat' : 
                           selectedPlacement === 'standard' ? 'Ausgewogenes Preis-Leistungs-Verhältnis' :
                           selectedPlacement === 'sidebar' ? 'Kontinuierliche Sichtbarkeit' :
                           selectedPlacement.startsWith('header-') ? 'Kostenfreie Zusatzplatzierung' : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bestätigung und Datenschutz */}
                <div style={{ marginBottom: '32px' }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    marginBottom: '16px'
                  }}>
                    <input
                      type="checkbox"
                      id="terms"
                      checked={personalData.agbAccepted}
                      onChange={(e) => setPersonalData({...personalData, agbAccepted: e.target.checked})}
                      style={{
                        marginTop: '2px',
                        width: '16px',
                        height: '16px'
                      }}
                    />
                    <label htmlFor="terms" style={{ fontSize: '14px', color: '#374151', lineHeight: '1.5' }}>
                      Ich stimme den <span style={{ color: '#3b82f6', textDecoration: 'underline' }}>Allgemeinen Geschäftsbedingungen</span> zu und habe die <span style={{ color: '#3b82f6', textDecoration: 'underline' }}>Datenschutzerklärung</span> zur Kenntnis genommen. *
                    </label>
                  </div>
                  
                  <div style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px'
                  }}>
                    <input
                      type="checkbox"
                      id="newsletter"
                      checked={personalData.newsletterAccepted}
                      onChange={(e) => setPersonalData({...personalData, newsletterAccepted: e.target.checked})}
                      style={{
                        marginTop: '2px',
                        width: '16px',
                        height: '16px'
                      }}
                    />
                    <label htmlFor="newsletter" style={{ fontSize: '14px', color: '#374151', lineHeight: '1.5' }}>
                      Ich möchte über neue Kampagnen und Angebote von EELOY informiert werden. (optional)
                    </label>
                  </div>
                </div>

                {/* CTA Buttons */}
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  paddingTop: '24px',
                  borderTop: '1px solid #e5e7eb'
                }}>
                  <button
                    onClick={() => {
                      setCurrentStep(3);
                      window.scrollTo(0, 0);
                    }}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#6b7280',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '14px'
                    }}
                  >
                    Zurück zu Persönliche Daten
                  </button>
                  
                  <button
                    onClick={async () => {
                      console.log('🚀 Starting final campaign submission process');
                      
                      // Step 1: Validate required fields
                      console.log('📋 Step 1: Validating required fields');
                      if (!personalData.vorname || !personalData.nachname || !personalData.firmenname || !personalData.email) {
                        console.error('❌ Required fields missing:', {
                          vorname: !!personalData.vorname,
                          nachname: !!personalData.nachname,
                          firmenname: !!personalData.firmenname,
                          email: !!personalData.email
                        });
                        alert('Bitte füllen Sie alle Pflichtfelder aus.');
                        return;
                      }

                      if (!personalData.agbAccepted) {
                        console.error('❌ AGB not accepted');
                        alert('Bitte stimmen Sie den Allgemeinen Geschäftsbedingungen zu.');
                        return;
                      }

                      console.log('✅ All required fields validated successfully');

                      try {
                        // Step 2: Collect all user selections locally
                        console.log('📊 Step 2: Collecting user selections locally');
                        
                        // Initialize sharedFiltersSnapshot with empty arrays/objects if no shared campaign selected
                        var sharedFiltersSnapshot = {
                          alter: [],
                          marken: [],
                          regionen: [],
                          kundentyp: '',
                          titel: '',
                          beschreibung: '',
                          kontakte: 0,
                          teilnehmerAnzahl: 1,
                          maxTeilnehmer: 1,
                          aktuelleteilnehmer: 0,
                          ersparnis: 0,
                          status: '',
                          verfügbareFürKampagnen: [],
                          erstelltAm: null,
                          erstelltVon: null,
                          bearbeitetAm: null
                        };

                        var sharedCampaignDetails = null;
                        var campaignSettings = null;
                        
                        if (kampagnenModus === 'geteilt' && selectedSharedFilter) {
                          console.log('🔍 Processing shared campaign request with selectedFilter:', selectedSharedFilter);
                          
                          // Find shared campaign record
                          var selectedFilter = verfuegbareSharedFilter.find(function(f) { return f.id === selectedSharedFilter; });
                          
                          if (selectedFilter) {
                            console.log('✅ Found shared campaign record:', selectedFilter);
                            
                            // Populate sharedFiltersSnapshot with actual data
                            sharedFiltersSnapshot = {
                              alter: selectedFilter.alter || [],
                              marken: selectedFilter.marken || [],
                              regionen: selectedFilter.regionen || [],
                              kundentyp: selectedFilter.kundentyp || '',
                              titel: selectedFilter.titel || selectedFilter.beschreibung || '',
                              beschreibung: selectedFilter.beschreibung || '',
                              kontakte: selectedFilter.kontakte || 0,
                              teilnehmerAnzahl: selectedFilter.teilnehmerAnzahl || 1,
                              maxTeilnehmer: selectedFilter.maxTeilnehmer || selectedFilter.teilnehmerAnzahl || 1,
                              aktuelleteilnehmer: selectedFilter.aktuelleteilnehmer || 0,
                              ersparnis: selectedFilter.ersparnis || 0,
                              status: selectedFilter.status || 'aktiv',
                              verfügbareFürKampagnen: selectedFilter.verfügbareFürKampagnen || [],
                              erstelltAm: selectedFilter.erstelltAm,
                              erstelltVon: selectedFilter.erstelltVon,
                              bearbeitetAm: selectedFilter.bearbeitetAm
                            };

                            console.log('📊 Populated sharedFiltersSnapshot:', sharedFiltersSnapshot);

                            // Create campaignSettings structure
                            campaignSettings = {
                              modus: 'geteilt',
                              selectedFilter: selectedSharedFilter,
                              sharedFiltersSnapshot: sharedFiltersSnapshot,
                              individualFilters: []
                            };

                            // Backward compatibility object
                            sharedCampaignDetails = {
                              id: selectedFilter.id,
                              titel: selectedFilter.titel || selectedFilter.beschreibung,
                              beschreibung: selectedFilter.beschreibung || '',
                              marken: selectedFilter.marken || [],
                              alter: selectedFilter.alter || [],
                              kundentyp: selectedFilter.kundentyp,
                              regionen: selectedFilter.regionen || [],
                              kontakte: selectedFilter.kontakte,
                              teilnehmerAnzahl: selectedFilter.teilnehmerAnzahl,
                              maxTeilnehmer: selectedFilter.maxTeilnehmer || selectedFilter.teilnehmerAnzahl,
                              aktuelleteilnehmer: selectedFilter.aktuelleteilnehmer || 0,
                              ersparnis: selectedFilter.ersparnis,
                              status: selectedFilter.status || 'aktiv',
                              erstelltAm: selectedFilter.erstelltAm,
                              erstelltVon: selectedFilter.erstelltVon || 'admin',
                              bearbeitetAm: selectedFilter.bearbeitetAm,
                              isDynamic: selectedFilter.isDynamic || false,
                              verfügbareFürKampagnen: selectedFilter.verfügbareFürKampagnen || []
                            };
                          } else {
                            console.error('❌ No shared campaign found with ID:', selectedSharedFilter);
                            alert('Fehler: Geteilte Kampagne nicht gefunden. Bitte wählen Sie eine andere Kampagne aus.');
                            return;
                          }
                        } else if (kampagnenModus === 'individuell') {
                          console.log('🔍 Processing individual campaign request');
                          
                          // For individual campaigns, keep sharedFiltersSnapshot empty and populate individualFilters
                          campaignSettings = {
                            modus: 'individuell',
                            selectedFilter: null,
                            sharedFiltersSnapshot: sharedFiltersSnapshot, // Empty snapshot for individual campaigns
                            individualFilters: individualFilters
                          };

                          console.log('✅ Individual campaignSettings created with empty sharedFiltersSnapshot');
                        } else {
                          console.error('❌ Invalid campaign mode or missing selection:', { kampagnenModus, selectedSharedFilter });
                          alert('Fehler: Bitte wählen Sie eine Kampagnen-Art und entsprechende Optionen aus.');
                          return;
                        }

                        console.log('✅ Final campaignSettings structure:', campaignSettings);

                        // Step 3: Prepare complete campaign data payload
                        console.log('📦 Step 3: Preparing campaign data payload');
                        const campaignData = {
                          personalData,
                          kampagnenModus,
                          selectedSharedFilter,
                          sharedCampaignDetails,
                          individualFilters,
                          campaignSettings,
                          selectedPlacement,
                          campaignName,
                          gesamtKosten: gesamtkosten,
                          erwarteteKontakte: aktuelleKontakte,
                          kostenkontakt: aktuellerPreis
                        };

                        console.log('📋 Complete campaign data payload:', campaignData);

                        // Step 4: Send single API request to server
                        console.log('🌐 Step 4: Sending API request to server');
                        const authToken = currentUser?.access_token || publicAnonKey;
                        console.log('🔐 Using auth token type:', authToken === publicAnonKey ? 'public' : 'user');
                        
                        const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/campaigns`, {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${authToken}`
                          },
                          body: JSON.stringify(campaignData)
                        });

                        console.log('📥 Server response status:', response.status);
                        
                        const result = await response.json();
                        console.log('📊 Server response data:', result);
                        
                        if (response.ok && result.success) {
                          console.log('✅ Campaign submission successful');
                          
                          // Update localStorage with requested campaign
                          if (typeof window !== 'undefined' && window.localStorage) {
                            try {
                              var userData = localStorage.getItem('eeloy_current_user');
                              var userId = 'anonymous';
                              if (userData) {
                                var user = JSON.parse(userData);
                                userId = user.id || user.email || 'anonymous';
                              }
                              
                              var storageKey = 'eeloy_requested_campaigns_' + userId;
                              var existingRequests = localStorage.getItem(storageKey);
                              var requestedCampaigns = existingRequests ? JSON.parse(existingRequests) : [];
                              
                              console.log('💾 Updating localStorage for user:', userId);
                              console.log('💾 Current requests:', requestedCampaigns);
                              
                              if (requestedCampaigns.indexOf(selectedCampaignId) === -1) {
                                requestedCampaigns.push(selectedCampaignId);
                                localStorage.setItem(storageKey, JSON.stringify(requestedCampaigns));
                                console.log('✅ Campaign marked as requested:', selectedCampaignId);
                              }
                            } catch (e) {
                              console.error('❌ Error updating localStorage:', e);
                            }
                          }

                          // Reset form data
                          console.log('🧹 Resetting form data');
                          setPersonalData({
                            vorname: '',
                            nachname: '',
                            position: '',
                            firmenname: '',
                            branche: '',
                            website: '',
                            email: '',
                            telefon: '',
                            zusatzinfos: '',
                            agbAccepted: false,
                            newsletterAccepted: false
                          });
                          setSelectedMarken([]);
                          setSelectedAlter([]);
                          setSelectedKundentyp('');
                          setSelectedRegionen([]);
                          setSelectedFahrzeugtyp([]);
                          setSelectedUnfallfrei('');
                          setSelectedHalterAlter('');
                          setSelectedPlacement('');
                          setKampagnenModus('');
                          setSelectedSharedFilter(null);
                          
                          // Navigate to success page
                          console.log('🎯 Navigating to success page');
                          setPage('danke');
                          setCurrentStep(0);
                          
                          if (typeof window !== 'undefined') {
                            window.eeloySubmittedCampaignId = result.campaignId;
                            window.dispatchEvent(new Event('eeloy-campaign-requested'));
                          }
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        } else {
                          console.error('❌ Campaign submission failed:', result);
                          alert('Fehler beim Übermitteln der Anfrage: ' + (result.error || 'Unbekannter Fehler'));
                        }
                      } catch (error) {
                        console.error('❌ Network error during campaign submission:', error);
                        alert('Netzwerkfehler beim Übermitteln der Anfrage. Bitte versuchen Sie es erneut.\n\nTechnische Details: ' + error.message);
                      } finally {
                        console.log('🏁 Campaign submission process completed');
                      }
                    }}
                    disabled={!personalData.agbAccepted || !personalData.vorname || !personalData.nachname || !personalData.firmenname || !personalData.email}
                    style={{
                      padding: '16px 32px',
                      backgroundColor: (!personalData.agbAccepted || !personalData.vorname || !personalData.nachname || !personalData.firmenname || !personalData.email) ? '#9ca3af' : '#10b981',
                      color: 'white',
                      borderRadius: '8px',
                      fontSize: '16px',
                      fontWeight: '600',
                      border: 'none',
                      cursor: (!personalData.agbAccepted || !personalData.vorname || !personalData.nachname || !personalData.firmenname || !personalData.email) ? 'not-allowed' : 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={function(e) {
                      if (personalData.agbAccepted && personalData.vorname && personalData.nachname && personalData.firmenname && personalData.email) {
                        e.currentTarget.style.backgroundColor = '#059669';
                        e.currentTarget.style.boxShadow = '0 6px 20px rgba(16, 185, 129, 0.4)';
                        e.currentTarget.style.opacity = '0.95';
                      }
                    }}
                    onMouseLeave={function(e) {
                      if (personalData.agbAccepted && personalData.vorname && personalData.nachname && personalData.firmenname && personalData.email) {
                        e.currentTarget.style.backgroundColor = '#10b981';
                        e.currentTarget.style.boxShadow = 'none';
                        e.currentTarget.style.opacity = '1';
                      }
                    }}
                  >
                    Anfrage jetzt abschicken
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Fixierte Kennzahlen-Sidebar */}
        <div style={{
          width: '280px',
          background: 'white',
          borderRadius: '12px',
          padding: '20px',
          border: '1px solid #e5e7eb',
          height: 'fit-content',
          position: 'sticky',
          top: '0'
        }}>
          <h3 style={{ fontSize: '18px', color: '#111827', marginBottom: '24px' }}>
            Live-Kalkulation
          </h3>

          {/* Gesamtkontakte */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
              Erreichbare Kontakte
            </div>
            <div style={{ 
              fontSize: '24px', 
              color: shouldShowValues ? '#111827' : '#9ca3af',
              padding: '12px',
              backgroundColor: shouldShowValues ? '#f8fafc' : '#f9fafb',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              {shouldShowValues ? formatNumber(aktuelleKontakte) : '−'}
            </div>
            <div style={{ 
              fontSize: '12px', 
              color: '#6b7280', 
              textAlign: 'center',
              marginTop: '4px'
            }}>
              {shouldShowValues ? 'von max. ' + formatNumber(maxKontakte) : 'Wählen Sie eine Kampagnen-Art'}
            </div>
          </div>

          {/* Preis pro Kontakt */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
              Preis pro Kontakt ab
            </div>
            <div style={{ 
              fontSize: '24px', 
              color: shouldShowValues ? '#3b82f6' : '#9ca3af',
              padding: '12px',
              backgroundColor: shouldShowValues ? '#f0f9ff' : '#f9fafb',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              {shouldShowValues ? formatPrice(aktuellerPreis) + ' €' : '−'}
            </div>
          </div>

          {/* Gesamtkosten */}
          <div style={{ marginBottom: '32px' }}>
            <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
              Gesamtkosten ab
            </div>
            <div style={{ 
              fontSize: '24px', 
              color: shouldShowValues ? '#10b981' : '#9ca3af',
              padding: '12px',
              backgroundColor: shouldShowValues ? '#f0fdf4' : '#f9fafb',
              borderRadius: '8px',
              textAlign: 'center'
            }}>
              {shouldShowValues ? formatNumber(gesamtkosten) + ' €' : '−'}
            </div>
          </div>

          {/* Ausgewählte Filter */}
          <div style={{ paddingTop: '20px', borderTop: '1px solid #e5e7eb' }}>
            <h4 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
              {kampagnenModus === 'geteilt' ? 'Geteilte Zielgruppe' : 'Ausgewählte Filter'}
            </h4>
            
            {/* Kampagnen-Modus Anzeige */}
            {kampagnenModus !== '' && (
              <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: kampagnenModus === 'geteilt' ? '#f0fdf4' : '#f0f9ff', borderRadius: '8px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Kampagnen-Art:</div>
                <div style={{ fontSize: '14px', color: '#111827', fontWeight: '600' }}>
                  {kampagnenModus === 'geteilt' ? 'Geteilte Kampagne' : 'Individuelle Kampagne'}
                </div>
                {kampagnenModus === 'geteilt' && selectedSharedFilter && (
                  <div style={{ fontSize: '12px', color: '#10b981', marginTop: '4px' }}>
                    {Math.round((1 - (1 / Math.max((verfuegbareSharedFilter.find(function(f) { return f.id === selectedSharedFilter; }) || {teilnehmerAnzahl: 1}).teilnehmerAnzahl || 1, 1))) * 100)}% günstiger
                  </div>
                )}
                {kampagnenModus === 'individuell' && (
                  <div style={{ fontSize: '12px', color: '#3b82f6', marginTop: '4px' }}>
                    Standard-Filter kostenlos
                  </div>
                )}
              </div>
            )}

            {/* Geteilte Kampagne: Filter-Details anzeigen */}
            {kampagnenModus === 'geteilt' && selectedSharedFilter && (
              <div>
                {React.createElement(function() {
                  var filter = verfuegbareSharedFilter.find(function(f) { return f.id === selectedSharedFilter; });
                  if (!filter) return null;
                  
                  return React.createElement('div', {
                    style: { display: 'flex', flexDirection: 'column', gap: '12px' }
                  }, [

                    React.createElement('div', {
                      key: 'marken',
                      style: { marginBottom: '12px' }
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                      }, 'Automarken:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '14px', color: '#111827' }
                      }, (filter.marken || []).join(', ') || 'Keine')
                    ]),
                    React.createElement('div', {
                      key: 'alter',
                      style: { marginBottom: '12px' }
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                      }, 'Fahrzeugalter:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '14px', color: '#111827' }
                      }, (filter.alter || []).join(', ') || 'Keine')
                    ]),
                    React.createElement('div', {
                      key: 'kundentyp',
                      style: { marginBottom: '12px' }
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                      }, 'Kundentyp:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '14px', color: '#111827' }
                      }, (filter.kundentyp === 'privat' ? 'Privatkunden' : filter.kundentyp === 'geschaeft' ? 'Geschäftskunden' : filter.kundentyp || 'Unbekannt'))
                    ]),
                    React.createElement('div', {
                      key: 'regionen',
                      style: { marginBottom: '12px' }
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                      }, 'Regionen:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '14px', color: '#111827' }
                      }, (filter.regionen || []).join(', ') || 'Alle')
                    ]),
                    // Verfügbare Kampagnen in Sidebar entfernt
                    false && React.createElement('div', {
                      key: 'verfügbare-kampagnen',
                      style: { marginBottom: '12px' }
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                      }, 'Verfügbar für:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '12px', color: '#10b981', fontWeight: '600' }
                      }, filter.verfügbareFürKampagnen.join(', '))
                    ])
                  ]);
                })}
              </div>
            )}

            {/* Individuelle Kampagne: Standard Filter */}
            {kampagnenModus === 'individuell' && selectedMarken.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Automarken:</div>
                <div style={{ fontSize: '14px', color: '#111827' }}>
                  {selectedMarken.join(', ')}
                </div>
              </div>
            )}

            {kampagnenModus === 'individuell' && selectedAlter.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Fahrzeugalter:</div>
                <div style={{ fontSize: '14px', color: '#111827' }}>
                  {selectedAlter.join(', ')}
                </div>
              </div>
            )}

            {kampagnenModus === 'individuell' && selectedKundentyp !== '' && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Kundentyp:</div>
                <div style={{ fontSize: '14px', color: '#111827' }}>
                  {selectedKundentyp === 'privat' ? 'Privatkunden' : 'Geschäftskunden'}
                </div>
              </div>
            )}

            {kampagnenModus === 'individuell' && selectedRegionen.length > 0 && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Regionen:</div>
                <div style={{ fontSize: '14px', color: '#111827' }}>
                  {selectedRegionen.join(', ')}
                </div>
              </div>
            )}

            {selectedPlacement !== '' && (
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Platzierung:</div>
                <div style={{ fontSize: '14px', color: '#111827' }}>
                  {selectedPlacement === 'premium' ? 'Premium (ganze Seite)' : 
                   selectedPlacement === 'standard' ? 'Standard (1/3 Seite)' :
                   selectedPlacement === 'sidebar' ? 'Seitliche Platzierung' :
                   selectedPlacement.startsWith('header-') ? 'Geteilte Platzierung' : 'Unbekannt'}
                </div>
              </div>
            )}

            {/* Premium-Filter Anzeige - nur bei individueller Kampagne */}
            {kampagnenModus === 'individuell' && (selectedFahrzeugtyp.length > 0 || selectedUnfallfrei !== '' || selectedHalterAlter !== '') && (
              <div style={{ 
                marginTop: '16px', 
                paddingTop: '16px', 
                borderTop: '1px solid #fbbf24',
                backgroundColor: '#fef3c7',
                padding: '12px',
                borderRadius: '8px'
              }}>
                <div style={{ fontSize: '12px', color: '#92400e', marginBottom: '8px', fontWeight: '600' }}>
                  Premium-Filter:
                </div>
                
                {selectedFahrzeugtyp.length > 0 && (
                  <div style={{ marginBottom: '8px' }}>
                    <div style={{ fontSize: '11px', color: '#92400e', marginBottom: '2px' }}>Fahrzeugtyp:</div>
                    <div style={{ fontSize: '13px', color: '#111827' }}>
                      {selectedFahrzeugtyp.join(', ')}
                    </div>
                  </div>
                )}

                {selectedUnfallfrei !== '' && (
                  <div style={{ marginBottom: '8px' }}>
                    <div style={{ fontSize: '11px', color: '#92400e', marginBottom: '2px' }}>Unfallfrei seit:</div>
                    <div style={{ fontSize: '13px', color: '#111827' }}>
                      {selectedUnfallfrei === '1jahr' ? '1 Jahr' :
                       selectedUnfallfrei === '3jahre' ? '3 Jahren' :
                       selectedUnfallfrei === '5jahre' ? '5 Jahren' :
                       selectedUnfallfrei === '10jahre' ? '10 Jahren' : selectedUnfallfrei}
                    </div>
                  </div>
                )}

                {selectedHalterAlter !== '' && (
                  <div style={{ marginBottom: '8px' }}>
                    <div style={{ fontSize: '11px', color: '#92400e', marginBottom: '2px' }}>Halteralter:</div>
                    <div style={{ fontSize: '13px', color: '#111827' }}>
                      {selectedHalterAlter === '18-25' ? '18-25 Jahre' :
                       selectedHalterAlter === '25-35' ? '25-35 Jahre' :
                       selectedHalterAlter === '35-60' ? '35-60 Jahre' :
                       selectedHalterAlter === '60+' ? '60+ Jahre' : selectedHalterAlter}
                    </div>
                  </div>
                )}
              </div>
            )}

            {kampagnenModus === 'individuell' && selectedMarken.length === 0 && selectedAlter.length === 0 && selectedKundentyp === '' && selectedRegionen.length === 0 && selectedPlacement === '' && selectedFahrzeugtyp.length === 0 && selectedUnfallfrei === '' && selectedHalterAlter === '' && (
              <div style={{ fontSize: '14px', color: '#9ca3af', fontStyle: 'italic' }}>
                Keine Filter ausgewählt
              </div>
            )}

            {!shouldShowValues && (
              <div style={{ fontSize: '14px', color: '#9ca3af', fontStyle: 'italic' }}>
                {kampagnenModus === '' ? 'Wählen Sie zunächst eine Kampagnen-Art' :
                 kampagnenModus === 'geteilt' ? 'Wählen Sie eine geteilte Zielgruppe aus' : 
                 'Keine Filter ausgewählt'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function DankePage({ setPage }) {
  // Hole Campaign ID aus dem globalen Objekt
  var campaignId = (typeof window !== 'undefined' && window.eeloySubmittedCampaignId) ? window.eeloySubmittedCampaignId : null;

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '70vh' }}>
      <div style={{
        maxWidth: '600px',
        background: 'white',
        borderRadius: '16px',
        padding: '48px',
        border: '1px solid #e5e7eb',
        textAlign: 'center',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)'
      }}>
        {/* Success Icon */}
        <div style={{
          width: '80px',
          height: '80px',
          backgroundColor: '#f0fdf4',
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 32px auto',
          border: '4px solid #bbf7d0'
        }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M20 6L9 17L4 12" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>

        {/* Hauptnachricht */}
        <h2 style={{ 
          fontSize: '28px', 
          color: '#111827', 
          marginBottom: '16px',
          fontWeight: '700'
        }}>
          Vielen Dank für Ihre Anfrage!
        </h2>
        
        <p style={{ 
          fontSize: '18px', 
          color: '#10b981', 
          marginBottom: '8px',
          fontWeight: '600'
        }}>
          Ihre Kampagnen-Anfrage wurde erfolgreich übermittelt
        </p>

        {/* Campaign ID */}
        {campaignId && (
          <div style={{
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '32px'
          }}>
            <div style={{ fontSize: '14px', color: '#166534', marginBottom: '8px' }}>
              Ihre Referenznummer:
            </div>
            <div style={{ 
              fontSize: '20px', 
              color: '#111827', 
              fontWeight: '700',
              fontFamily: 'monospace',
              letterSpacing: '1px'
            }}>
              {campaignId}
            </div>
          </div>
        )}

        {/* Weitere Schritte */}
        <div style={{
          backgroundColor: '#f8fafc',
          borderRadius: '12px',
          padding: '24px',
          marginBottom: '32px',
          textAlign: 'left'
        }}>
          <h3 style={{ 
            fontSize: '18px', 
            color: '#111827', 
            marginBottom: '16px',
            textAlign: 'center'
          }}>
            Wie geht es weiter?
          </h3>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <div style={{
                width: '24px',
                height: '24px',
                backgroundColor: '#3b82f6',
                color: 'white',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                fontWeight: '600',
                marginTop: '2px',
                minWidth: '24px'
              }}>
                1
              </div>
              <div>
                <div style={{ fontSize: '16px', color: '#111827', fontWeight: '600', marginBottom: '4px' }}>
                  Prüfung Ihrer Anfrage
                </div>
                <div style={{ fontSize: '14px', color: '#6b7280' }}>
                  Unser Team prüft Ihre Kampagnen-Anfrage und erstellt ein individuelles Angebot
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <div style={{
                width: '24px',
                height: '24px',
                backgroundColor: '#3b82f6',
                color: 'white',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                fontWeight: '600',
                marginTop: '2px',
                minWidth: '24px'
              }}>
                2
              </div>
              <div>
                <div style={{ fontSize: '16px', color: '#111827', fontWeight: '600', marginBottom: '4px' }}>
                  Persönliche Kontaktaufnahme
                </div>
                <div style={{ fontSize: '14px', color: '#6b7280' }}>
                  Wir melden uns <strong>innerhalb von 24 Stunden</strong> per E-Mail oder Telefon bei Ihnen
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <div style={{
                width: '24px',
                height: '24px',
                backgroundColor: '#3b82f6',
                color: 'white',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                fontWeight: '600',
                marginTop: '2px',
                minWidth: '24px'
              }}>
                3
              </div>
              <div>
                <div style={{ fontSize: '16px', color: '#111827', fontWeight: '600', marginBottom: '4px' }}>
                  Finalisierung & Buchung
                </div>
                <div style={{ fontSize: '14px', color: '#6b7280' }}>
                  Gemeinsam optimieren wir Ihre Kampagne und führen die finale Buchung durch
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Kontakt Info */}
        <div style={{
          backgroundColor: '#fef3c7',
          border: '1px solid #fde68a',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '32px'
        }}>
          <div style={{ fontSize: '16px', color: '#92400e', fontWeight: '600', marginBottom: '8px' }}>
            Haben Sie Fragen?
          </div>
          <div style={{ fontSize: '14px', color: '#92400e' }}>
            Kontaktieren Sie uns jederzeit unter: <strong>info@eeloy.com</strong>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
          <button
            onClick={() => setPage('dashboard')}
            style={{
              padding: '12px 24px',
              backgroundColor: '#3b82f6',
              color: 'white',
              borderRadius: '8px',
              fontSize: '16px',
              fontWeight: '600',
              border: 'none',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={function(e) {
              e.currentTarget.style.backgroundColor = '#2563eb';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
              e.currentTarget.style.opacity = '0.95';
            }}
            onMouseLeave={function(e) {
              e.currentTarget.style.backgroundColor = '#3b82f6';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.opacity = '1';
            }}
          >
            Zum Dashboard
          </button>
          
          <button
            onClick={() => setPage('neue-kampagne')}
            style={{
              padding: '12px 24px',
              backgroundColor: 'white',
              color: '#3b82f6',
              borderRadius: '8px',
              fontSize: '16px',
              fontWeight: '600',
              border: '2px solid #3b82f6',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={function(e) {
              e.currentTarget.style.backgroundColor = '#3b82f6';
              e.currentTarget.style.color = 'white';
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(59, 130, 246, 0.3)';
            }}
            onMouseLeave={function(e) {
              e.currentTarget.style.backgroundColor = 'white';
              e.currentTarget.style.color = '#3b82f6';
              e.currentTarget.style.transform = 'translateY(0px)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            Weitere Kampagne buchen
          </button>
        </div>
      </div>
    </div>
  );
}

function AnfragenPage({ currentUser, setPage, setSelectedAnfrageDetail }) {
  const [anfragen, setAnfragen] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState('datum'); // 'datum', 'kosten', 'status'
  const [sortOrder, setSortOrder] = useState('desc'); // 'asc', 'desc'
  const [statusFilter, setStatusFilter] = useState('alle');
  const [kampagnenFilter, setKampagnenFilter] = useState('alle');

  // Prüfe ob aktueller User ein Admin ist
  var isCurrentUserAdmin = isAdmin(currentUser);

  // Anfragen beim Laden der Komponente abrufen
  useEffect(() => {
    loadAnfragen();
  }, []);

  var loadAnfragen = async function() {
    try {
      setLoading(true);
      // Use current user's access token for authenticated request
      const authToken = currentUser?.access_token || publicAnonKey;
      var response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/campaigns/list`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });

      if (response.ok) {
        var result = await response.json();
        if (result.success && result.campaigns) {
          setAnfragen(result.campaigns);
          console.log(`Loaded ${result.campaigns.length} campaigns${isCurrentUserAdmin ? ' (Admin view - all campaigns)' : ' (User view)'}`);
        } else {
          console.log('Keine Anfragen gefunden oder Fehler:', result);
        }
      } else {
        console.error('Fehler beim Laden der Anfragen:', response.status);
      }
    } catch (error) {
      console.error('Netzwerkfehler beim Laden der Anfragen:', error);
    } finally {
      setLoading(false);
    }
  };

  // Status bestimmen aus den Anfrage-Daten
  var getStatus = function(anfrage) {
    return anfrage.status || 'Ausstehend';
  };

  // Eindeutige Kampagnennamen für Filter extrahieren
  var uniqueCampaignNames = [...new Set(anfragen.map(function(anfrage) {
    return anfrage.campaignName || 'Unbekannte Kampagne';
  }))].sort();

  // Anfragen sortieren und filtern
  var sortedAndFilteredAnfragen = anfragen
    .filter(function(anfrage) {
      // Status-Filter
      if (statusFilter !== 'alle' && getStatus(anfrage) !== statusFilter) {
        return false;
      }
      // Kampagnen-Filter
      if (kampagnenFilter !== 'alle' && (anfrage.campaignName || 'Unbekannte Kampagne') !== kampagnenFilter) {
        return false;
      }
      return true;
    })
    .sort(function(a, b) {
      if (sortBy === 'datum') {
        var dateA = new Date(a.timestamp);
        var dateB = new Date(b.timestamp);
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
      } else if (sortBy === 'kosten') {
        return sortOrder === 'desc' ? b.gesamtKosten - a.gesamtKosten : a.gesamtKosten - b.gesamtKosten;
      } else if (sortBy === 'kampagne') {
        return sortOrder === 'desc' ? 
          b.campaignName.localeCompare(a.campaignName) : 
          a.campaignName.localeCompare(b.campaignName);
      }
      return 0;
    });

  var formatDate = function(timestamp) {
    var date = new Date(timestamp);
    return date.toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  var getStatusColor = function(status) {
    if (status === 'Ausstehend') return { bg: '#fef3c7', text: '#92400e' };
    if (status === 'Angenommen') return { bg: '#dcfce7', text: '#166534' };
    if (status === 'Abgelehnt') return { bg: '#fee2e2', text: '#dc2626' };
    return { bg: '#f3f4f6', text: '#6b7280' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header mit Statistiken */}
      <div style={{ display: 'grid', gridTemplateColumns: isCurrentUserAdmin ? 'repeat(4, 1fr)' : 'repeat(2, 1fr)', gap: '24px' }}>
        <div style={{
          background: 'white',
          borderRadius: '12px',
          padding: '24px',
          border: '1px solid #e5e7eb'
        }}>
          <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
            {isCurrentUserAdmin ? 'Alle Anfragen' : 'Ihre Anfragen'}
          </div>
          <div style={{ fontSize: '32px', color: '#111827' }}>
            {anfragen.length}
          </div>
        </div>

        <div style={{
          background: 'white',
          borderRadius: '12px',
          padding: '24px',
          border: '1px solid #e5e7eb'
        }}>
          <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
            Gesamtvolumen
          </div>
          <div style={{ fontSize: '32px', color: '#10b981' }}>
            {formatNumber(anfragen.reduce(function(sum, anfrage) {
              return sum + (anfrage.gesamtKosten || 0);
            }, 0))} €
          </div>
        </div>

        {/* Admin-spezifische Statistiken */}
        {isCurrentUserAdmin && (
          <>
            <div style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              border: '1px solid #e5e7eb'
            }}>
              <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
                Eindeutige Kunden
              </div>
              <div style={{ fontSize: '32px', color: '#3b82f6' }}>
                {new Set(anfragen.map(function(anfrage) { return anfrage.userEmail; })).size}
              </div>
            </div>

            <div style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              border: '1px solid #e5e7eb'
            }}>
              <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>
                Ø Auftragswert
              </div>
              <div style={{ fontSize: '32px', color: '#8b5cf6' }}>
                {anfragen.length > 0 ? formatNumber(Math.round(anfragen.reduce(function(sum, anfrage) {
                  return sum + (anfrage.gesamtKosten || 0);
                }, 0) / anfragen.length)) + ' €' : '0 €'}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Anfragen Liste */}
      <div style={{
        background: 'white',
        borderRadius: '12px',
        padding: '32px',
        border: '1px solid #e5e7eb'
      }}>
        {/* Header mit Filteroptionen */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h3 style={{ fontSize: '20px', color: '#111827' }}>
            {isCurrentUserAdmin ? 'Alle Kampagnen-Anfragen' : 'Ihre Kampagnen-Anfragen'} ({sortedAndFilteredAnfragen.length})
          </h3>
          
          <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                padding: '8px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: 'white'
              }}
            >
              <option value="alle">Alle Status</option>
              <option value="Ausstehend">Ausstehend</option>
              <option value="Angenommen">Angenommen</option>
              <option value="Abgelehnt">Abgelehnt</option>
            </select>

            {/* Kampagnen Filter */}
            <select
              value={kampagnenFilter}
              onChange={(e) => setKampagnenFilter(e.target.value)}
              style={{
                padding: '8px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: 'white'
              }}
            >
              <option value="alle">Alle Kampagnen</option>
              {uniqueCampaignNames.map(function(campaignName) {
                return React.createElement('option', {
                  key: campaignName,
                  value: campaignName
                }, campaignName);
              })}
            </select>

            {/* Sortierung */}


            {/* Refresh Button */}
            <button
              onClick={loadAnfragen}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#3b82f6',
                color: 'white',
                borderRadius: '6px',
                fontSize: '14px',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.6 : 1
              }}
            >
              {loading ? 'Lädt...' : 'Aktualisieren'}
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div style={{ textAlign: 'center', padding: '48px' }}>
            <div style={{ fontSize: '16px', color: '#6b7280' }}>
              Anfragen werden geladen...
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && anfragen.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px' }}>

            <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '8px' }}>
              Noch keine Anfragen
            </h4>
            <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '24px' }}>
              Sie haben noch keine Kampagnen-Anfragen gestellt.
            </p>
            <button
              onClick={() => setPage('neue-kampagne')}
              style={{
                padding: '12px 24px',
                backgroundColor: '#3b82f6',
                color: 'white',
                borderRadius: '8px',
                fontSize: '14px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                border: 'none'
              }}
              onMouseEnter={function(e) {
                e.currentTarget.style.backgroundColor = '#2563eb';
                e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
                e.currentTarget.style.opacity = '0.95';
              }}
              onMouseLeave={function(e) {
                e.currentTarget.style.backgroundColor = '#3b82f6';
                e.currentTarget.style.boxShadow = 'none';
                e.currentTarget.style.opacity = '1';
              }}
            >
              Erste Kampagne erstellen
            </button>
          </div>
        )}

        {/* Anfragen Liste */}
        {!loading && sortedAndFilteredAnfragen.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {sortedAndFilteredAnfragen.map(function(anfrage, index) {
              var status = getStatus(anfrage);
              var statusColors = getStatusColor(status);
              
              return React.createElement('div', {
                key: anfrage.campaignName + '-' + index,
                style: {
                  border: '1px solid #e5e7eb',
                  borderRadius: '12px',
                  padding: '24px',
                  backgroundColor: 'white',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                  transition: 'all 0.2s ease',
                  cursor: isCurrentUserAdmin ? 'pointer' : 'default'
                },
                onClick: isCurrentUserAdmin ? function() {
                  setSelectedAnfrageDetail(anfrage);
                  setPage('anfrage-detail');
                  window.scrollTo(0, 0);
                } : undefined,
                onMouseEnter: function(e) {
                  e.currentTarget.style.boxShadow = '0 8px 25px rgba(0, 0, 0, 0.15)';
                  e.currentTarget.style.opacity = '0.95';
                  if (isCurrentUserAdmin) {
                    e.currentTarget.style.borderColor = '#3b82f6';
                  }
                },
                onMouseLeave: function(e) {
                  e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.1)';
                  e.currentTarget.style.borderColor = '#e5e7eb';
                  e.currentTarget.style.opacity = '1';
                }
              }, [
                // Header Row
                React.createElement('div', {
                  key: 'header',
                  style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }
                }, [
                  React.createElement('div', {
                    key: 'left'
                  }, [
                    React.createElement('div', {
                      key: 'title-row',
                      style: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '4px' }
                    }, [
                      React.createElement('h4', {
                        key: 'title',
                        style: { fontSize: '18px', color: '#111827', margin: 0 }
                      }, isCurrentUserAdmin ? 
                        (anfrage.personalData?.firmenname || 'Unbekanntes Unternehmen') : 
                        (anfrage.campaignName || 'Unbekannte Kampagne'))
                    ]),
                    // Nur für Admin: Kampagnen-Name als Untertitel anzeigen
                    isCurrentUserAdmin && React.createElement('p', {
                      key: 'campaign',
                      style: { fontSize: '15px', color: '#111827', margin: 0, marginTop: '4px', fontWeight: '600' }
                    }, anfrage.campaignName || 'Unbekannte Kampagne'),
                    React.createElement('p', {
                      key: 'date',
                      style: { fontSize: '14px', color: '#6b7280', margin: 0 }
                    }, formatDate(anfrage.timestamp))
                  ]),
                  React.createElement('div', {
                    key: 'right',
                    style: { display: 'flex', alignItems: 'center', gap: '16px' }
                  }, [
                    React.createElement('span', {
                      key: 'status',
                      style: {
                        padding: '6px 12px',
                        fontSize: '12px',
                        backgroundColor: statusColors.bg,
                        color: statusColors.text,
                        borderRadius: '16px',
                        fontWeight: '600'
                      }
                    }, status),
                    React.createElement('div', {
                      key: 'cost',
                      style: { textAlign: 'right' }
                    }, [
                      React.createElement('div', {
                        key: 'amount',
                        style: { fontSize: '20px', color: '#10b981', fontWeight: '700' }
                      }, formatNumber(anfrage.gesamtKosten || 0) + ' €'),
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '12px', color: '#6b7280' }
                      }, 'Gesamtkosten')
                    ])
                  ])
                ]),

                // Details Grid
                React.createElement('div', {
                  key: 'details',
                  style: { display: 'grid', gridTemplateColumns: isCurrentUserAdmin ? 'repeat(5, 1fr)' : 'repeat(4, 1fr)', gap: '24px', marginBottom: '20px' }
                }, [
                  React.createElement('div', {
                    key: 'kontakte'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Erwartete Kontakte:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '16px', color: '#111827', fontWeight: '600' }
                    }, formatNumber(anfrage.erwarteteKontakte || 0))
                  ]),
                  React.createElement('div', {
                    key: 'cpc'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Preis pro Kontakt:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '16px', color: '#111827', fontWeight: '600' }
                    }, (anfrage.kostenkontakt || 0).toFixed(2).replace('.', ',') + ' €')
                  ]),
                  React.createElement('div', {
                    key: 'modus'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Kampagnen-Art:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '16px', color: '#111827', fontWeight: '600' }
                    }, anfrage.kampagnenModus === 'geteilt' ? 'Geteilt' : 'Individuell')
                  ]),
                  React.createElement('div', {
                    key: 'placement'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Platzierung:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '16px', color: '#111827', fontWeight: '600' }
                    }, anfrage.selectedPlacement === 'premium' ? 'Premium' :
                       anfrage.selectedPlacement === 'standard' ? 'Standard' :
                       anfrage.selectedPlacement === 'sidebar' ? 'Seitlich' :
                       anfrage.selectedPlacement && anfrage.selectedPlacement.startsWith('header-') ? 'Geteilt' : 'Unbekannt')
                  ]),
                  // Admin-spezifische Spalte
                  isCurrentUserAdmin && React.createElement('div', {
                    key: 'admin-info'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Benutzer-ID:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '13px', color: '#7c3aed', fontWeight: '600', fontFamily: 'monospace' }
                    }, (anfrage.userId || 'unknown').length > 15 ? (anfrage.userId || 'unknown').substring(0, 12) + '...' : (anfrage.userId || 'unknown'))
                  ])
                ]),

                // Personal Data
                React.createElement('div', {
                  key: 'personal-data',
                  style: {
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px',
                    padding: '16px',
                    border: '1px solid #e2e8f0'
                  }
                }, [
                  React.createElement('div', {
                    key: 'personal-header',
                    style: { fontSize: '14px', color: '#6b7280', marginBottom: '12px', fontWeight: '600' }
                  }, 'Kontaktdaten:'),
                  React.createElement('div', {
                    key: 'personal-details',
                    style: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }
                  }, [
                    React.createElement('div', {
                      key: 'name'
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '11px', color: '#6b7280', marginBottom: '2px' }
                      }, 'Name:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '13px', color: '#111827' }
                      }, (anfrage.personalData?.vorname || '') + ' ' + (anfrage.personalData?.nachname || ''))
                    ]),
                    React.createElement('div', {
                      key: 'company'
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '11px', color: '#6b7280', marginBottom: '2px' }
                      }, 'E-Mail:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '13px', color: '#111827' }
                      }, anfrage.personalData?.email || anfrage.userEmail || 'Nicht angegeben')
                    ]),
                    React.createElement('div', {
                      key: 'email'
                    }, [
                      React.createElement('div', {
                        key: 'label',
                        style: { fontSize: '11px', color: '#6b7280', marginBottom: '2px' }
                      }, 'Telefon:'),
                      React.createElement('div', {
                        key: 'value',
                        style: { fontSize: '13px', color: '#111827' }
                      }, anfrage.personalData?.telefon || 'Nicht angegeben')
                    ])
                  ])
                ])
              ]);
            })}
          </div>
        )}

        {/* Filtered Empty State */}
        {!loading && anfragen.length > 0 && sortedAndFilteredAnfragen.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px' }}>
            <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔍</div>
            <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '8px' }}>
              Keine Anfragen gefunden
            </h4>
            <p style={{ fontSize: '14px', color: '#6b7280' }}>
              Keine Anfragen entsprechen den gewählten Filterkriterien.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function ReportingPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{
        maxWidth: '800px',
        background: 'white',
        borderRadius: '12px',
        padding: '48px',
        border: '1px solid #e5e7eb'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <h2 style={{ fontSize: '24px', color: '#111827', marginBottom: '8px' }}>
            Analytics & Reporting
          </h2>
          <p style={{ fontSize: '16px', color: '#6b7280' }}>
            Detaillierte Insights zu Ihren Kampagnen
          </p>
        </div>
        
        <div style={{ background: '#f8fafc', padding: '24px', borderRadius: '8px', textAlign: 'center' }}>
          <p style={{ fontSize: '16px', color: '#6b7280' }}>
            Erweiterte Reports werden bald verfügbar sein
          </p>
        </div>
      </div>
    </div>
  );
}

function AnfrageDetailPage({ currentUser, setPage, selectedAnfrage, setSelectedAnfrageDetail }) {
  const [currentStatus, setCurrentStatus] = useState(selectedAnfrage?.status || 'Ausstehend');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDeletingCampaign, setIsDeletingCampaign] = useState(false);
  

  if (!selectedAnfrage) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div style={{
          background: 'white',
          borderRadius: '12px',
          padding: '48px',
          border: '1px solid #e5e7eb',
          textAlign: 'center'
        }}>
          <h3 style={{ fontSize: '20px', color: '#111827', marginBottom: '8px' }}>
            Keine Anfrage ausgewählt
          </h3>
          <p style={{ fontSize: '14px', color: '#6b7280', marginBottom: '24px' }}>
            Bitte wählen Sie eine Anfrage aus der Liste aus.
          </p>
          <button
            onClick={() => setPage('anfragen')}
            style={{
              padding: '12px 24px',
              backgroundColor: '#3b82f6',
              color: 'white',
              borderRadius: '8px',
              fontSize: '14px',
              cursor: 'pointer'
            }}
          >
            Zurück zur Anfragen-Liste
          </button>
        </div>
      </div>
    );
  }

  var formatDate = function(timestamp) {
    var date = new Date(timestamp);
    return date.toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  var getStatusColor = function(status) {
    if (status === 'Ausstehend') return { bg: '#fef3c7', text: '#92400e', border: '#fde68a' };
    if (status === 'Angenommen') return { bg: '#dcfce7', text: '#166534', border: '#bbf7d0' };
    if (status === 'Abgelehnt') return { bg: '#fee2e2', text: '#dc2626', border: '#fecaca' };
    return { bg: '#f3f4f6', text: '#6b7280', border: '#e5e7eb' };
  };

  var status = currentStatus;
  var statusColors = getStatusColor(status);

  var updateCampaignStatus = async function(newStatus) {
    if (isUpdatingStatus) return;
    
    try {
      setIsUpdatingStatus(true);
      
      // Comprehensive debugging
      console.log('🔍 DEBUG: Starting status update process');
      console.log('🔍 DEBUG: newStatus:', newStatus);
      console.log('🔍 DEBUG: selectedAnfrage:', selectedAnfrage);
      console.log('🔍 DEBUG: currentUser:', currentUser);
      console.log('🔍 DEBUG: projectId:', projectId);
      console.log('🔍 DEBUG: publicAnonKey:', publicAnonKey ? 'Present' : 'Missing');
      
      // Check if required variables are available
      if (!projectId) {
        console.error('❌ ERROR: projectId is not defined');
        alert('Konfigurationsfehler: Projekt-ID fehlt. Bitte laden Sie die Seite neu.');
        return;
      }
      
      if (!publicAnonKey) {
        console.error('❌ ERROR: publicAnonKey is not defined');
        alert('Konfigurationsfehler: API-Schlüssel fehlt. Bitte laden Sie die Seite neu.');
        return;
      }
      
      // Use campaignId or fallback to id or campaignName
      var campaignIdentifier = selectedAnfrage.campaignId || selectedAnfrage.id || selectedAnfrage.campaignName;
      
      console.log('🔍 DEBUG: campaignIdentifier candidates:');
      console.log('  - campaignId:', selectedAnfrage.campaignId);
      console.log('  - id:', selectedAnfrage.id);
      console.log('  - campaignName:', selectedAnfrage.campaignName);
      console.log('  - chosen identifier:', campaignIdentifier);
      
      if (!campaignIdentifier) {
        console.error('❌ ERROR: No campaign identifier found');
        alert('Fehler: Kampagnen-ID nicht gefunden. Bitte laden Sie die Seite neu.');
        return;
      }
      
      // Prepare authentication
      const authToken = currentUser?.access_token || publicAnonKey;
      console.log('🔍 DEBUG: Using auth token type:', currentUser?.access_token ? 'User token' : 'Public key');
      
      // Construct URL
      const url = `https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/campaigns/${encodeURIComponent(campaignIdentifier)}/status`;
      console.log('📤 DEBUG: Request URL:', url);
      console.log('📤 DEBUG: Request payload:', { status: newStatus });
      
      // Send status update to server
      console.log('📤 SENDING: Status update request...');
      const response = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({ status: newStatus })
      });

      console.log('📥 RESPONSE: Status:', response.status);
      console.log('📥 RESPONSE: Status text:', response.statusText);
      console.log('📥 RESPONSE: Headers:', Object.fromEntries(response.headers.entries()));
      
      // Try to parse response
      let result;
      try {
        const responseText = await response.text();
        console.log('📥 RESPONSE: Raw text:', responseText);
        result = JSON.parse(responseText);
        console.log('📥 RESPONSE: Parsed JSON:', result);
      } catch (parseError) {
        console.error('❌ ERROR: Failed to parse response as JSON:', parseError);
        alert('Serverfehler: Ungültige Antwort erhalten. Bitte versuchen Sie es erneut.\n\nTechnische Details: ' + parseError.message);
        return;
      }

      if (response.ok && result && result.success) {
        console.log('✅ SUCCESS: Status update successful');
        
        // Update local state
        setCurrentStatus(newStatus);
        
        // Update the selected anfrage object to reflect the new status
        const updatedAnfrage = {
          ...selectedAnfrage,
          status: newStatus,
          statusUpdatedAt: new Date().toISOString(),
          statusUpdatedBy: 'admin'
        };
        setSelectedAnfrageDetail(updatedAnfrage);
        
        console.log(`✅ Status erfolgreich geändert: ${newStatus}`);
        
        // Optional: Show success message
        // alert(`Status erfolgreich auf "${newStatus}" geändert!`);
        
      } else {
        console.error('❌ ERROR: Status update failed');
        console.error('❌ ERROR: Response status:', response.status);
        console.error('❌ ERROR: Response body:', result);
        
        var errorMessage = 'Unbekannter Fehler';
        
        if (!response.ok) {
          if (response.status === 404) {
            errorMessage = 'Kampagne nicht gefunden. Möglicherweise wurde sie bereits gelöscht.';
          } else if (response.status === 403) {
            errorMessage = 'Keine Berechtigung für diese Aktion. Bitte loggen Sie sich erneut ein.';
          } else if (response.status === 500) {
            errorMessage = 'Interner Serverfehler. Bitte kontaktieren Sie den Administrator.';
          } else {
            errorMessage = `Server-Fehler (${response.status}: ${response.statusText})`;
          }
        } else if (result && result.error) {
          errorMessage = result.error;
        }
        
        alert('❌ Fehler beim Ändern des Status:\n\n' + errorMessage + '\n\nBitte versuchen Sie es erneut oder laden Sie die Seite neu.');
      }
    } catch (error) {
      console.error('❌ NETWORK ERROR: Status update failed with exception:', error);
      console.error('❌ ERROR DETAILS:', {
        name: error.name,
        message: error.message,
        stack: error.stack
      });
      
      var errorMsg = 'Netzwerkfehler beim Ändern des Status:\n\n';
      
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        errorMsg += 'Verbindung zum Server fehlgeschlagen. Bitte prüfen Sie Ihre Internetverbindung.\n\n';
      } else if (error.name === 'AbortError') {
        errorMsg += 'Anfrage wurde abgebrochen. Bitte versuchen Sie es erneut.\n\n';
      } else {
        errorMsg += error.message + '\n\n';
      }
      
      errorMsg += 'Technische Details: ' + error.name;
      
      alert(errorMsg + '\n\nBitte versuchen Sie es erneut oder laden Sie die Seite neu.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  var deleteCampaign = async function() {
    if (isDeletingCampaign) return;
    
    // Bestätigungsdialog
    var confirmDelete = confirm(
      `Möchten Sie diese Kampagnen-Anfrage wirklich löschen?\n\n` +
      `Kampagne: ${selectedAnfrage.campaignName || 'Unbekannte Kampagne'}\n` +
      `Unternehmen: ${selectedAnfrage.personalData?.firmenname || 'Unbekannt'}\n` +
      `Datum: ${formatDate(selectedAnfrage.timestamp)}\n\n` +
      `ACHTUNG: Diese Aktion kann nicht rückgängig gemacht werden!`
    );
    
    if (!confirmDelete) {
      return;
    }
    
    try {
      setIsDeletingCampaign(true);
      
      console.log('🗑️ DEBUG: Starting campaign deletion process');
      console.log('🗑️ DEBUG: selectedAnfrage:', selectedAnfrage);
      
      // Check if required variables are available
      if (!projectId) {
        console.error('❌ ERROR: projectId is not defined');
        alert('Konfigurationsfehler: Projekt-ID fehlt. Bitte laden Sie die Seite neu.');
        return;
      }
      
      if (!publicAnonKey) {
        console.error('❌ ERROR: publicAnonKey is not defined');
        alert('Konfigurationsfehler: API-Schlüssel fehlt. Bitte laden Sie die Seite neu.');
        return;
      }
      
      // Use campaignId or fallback to id or campaignName
      var campaignIdentifier = selectedAnfrage.campaignId || selectedAnfrage.id || selectedAnfrage.campaignName;
      
      console.log('🗑️ DEBUG: campaignIdentifier candidates:');
      console.log('  - campaignId:', selectedAnfrage.campaignId);
      console.log('  - id:', selectedAnfrage.id);
      console.log('  - campaignName:', selectedAnfrage.campaignName);
      console.log('  - chosen identifier:', campaignIdentifier);
      
      if (!campaignIdentifier) {
        console.error('❌ ERROR: No campaign identifier found');
        alert('Fehler: Kampagnen-ID nicht gefunden. Bitte laden Sie die Seite neu.');
        return;
      }
      
      // Prepare authentication
      const authToken = currentUser?.access_token || publicAnonKey;
      console.log('🗑️ DEBUG: Using auth token type:', currentUser?.access_token ? 'User token' : 'Public key');
      
      // Construct URL
      const url = `https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/campaigns/${encodeURIComponent(campaignIdentifier)}`;
      console.log('🗑️ DEBUG: Delete URL:', url);
      
      // Send delete request to server
      console.log('🗑️ SENDING: Campaign deletion request...');
      const response = await fetch(url, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        }
      });

      console.log('📥 RESPONSE: Status:', response.status);
      console.log('📥 RESPONSE: Status text:', response.statusText);
      
      // Try to parse response
      let result;
      try {
        const responseText = await response.text();
        console.log('📥 RESPONSE: Raw text:', responseText);
        if (responseText) {
          result = JSON.parse(responseText);
          console.log('📥 RESPONSE: Parsed JSON:', result);
        }
      } catch (parseError) {
        console.log('📥 RESPONSE: No JSON response (could be expected for DELETE)');
        result = { success: response.ok };
      }

      if (response.ok) {
        console.log('✅ SUCCESS: Campaign deletion successful');
        
        // Show success message
        alert(`✅ Kampagnen-Anfrage erfolgreich gelöscht!\n\n` +
              `Die Anfrage von "${selectedAnfrage.personalData?.firmenname || 'Unbekanntes Unternehmen'}" ` +
              `für die Kampagne "${selectedAnfrage.campaignName || 'Unbekannte Kampagne'}" wurde aus der Datenbank entfernt.`);
        
        // Clear selected anfrage and navigate back to list
        setSelectedAnfrageDetail(null);
        setPage('anfragen');
        
      } else {
        console.error('❌ ERROR: Campaign deletion failed');
        console.error('❌ ERROR: Response status:', response.status);
        console.error('❌ ERROR: Response body:', result);
        
        var errorMessage = 'Unbekannter Fehler';
        
        if (response.status === 404) {
          errorMessage = 'Kampagne nicht gefunden. Möglicherweise wurde sie bereits gelöscht.';
        } else if (response.status === 403) {
          errorMessage = 'Keine Berechtigung für diese Aktion. Bitte loggen Sie sich erneut ein.';
        } else if (response.status === 500) {
          errorMessage = 'Interner Serverfehler. Bitte kontaktieren Sie den Administrator.';
        } else {
          errorMessage = `Server-Fehler (${response.status}: ${response.statusText})`;
        }
        
        if (result && result.error) {
          errorMessage = result.error;
        }
        
        alert('❌ Fehler beim Löschen der Kampagne:\n\n' + errorMessage + '\n\nBitte versuchen Sie es erneut oder laden Sie die Seite neu.');
      }
    } catch (error) {
      console.error('❌ NETWORK ERROR: Campaign deletion failed with exception:', error);
      console.error('❌ ERROR DETAILS:', {
        name: error.name,
        message: error.message,
        stack: error.stack
      });
      
      var errorMsg = 'Netzwerkfehler beim Löschen der Kampagne:\n\n';
      
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        errorMsg += 'Verbindung zum Server fehlgeschlagen. Bitte prüfen Sie Ihre Internetverbindung.\n\n';
      } else if (error.name === 'AbortError') {
        errorMsg += 'Anfrage wurde abgebrochen. Bitte versuchen Sie es erneut.\n\n';
      } else {
        errorMsg += error.message + '\n\n';
      }
      
      errorMsg += 'Technische Details: ' + error.name;
      
      alert(errorMsg + '\n\nBitte versuchen Sie es erneut oder laden Sie die Seite neu.');
    } finally {
      setIsDeletingCampaign(false);
    }
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
      {/* Zurück-Button */}
      <div style={{ marginBottom: '24px' }}>
        <button
          onClick={() => setPage('anfragen')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 16px',
            backgroundColor: '#f8fafc',
            color: '#374151',
            borderRadius: '8px',
            fontSize: '14px',
            border: '1px solid #e2e8f0',
            cursor: 'pointer',
            transition: 'all 0.2s ease'
          }}
          onMouseEnter={function(e) {
            e.currentTarget.style.backgroundColor = '#f1f5f9';
            e.currentTarget.style.borderColor = '#cbd5e1';
          }}
          onMouseLeave={function(e) {
            e.currentTarget.style.backgroundColor = '#f8fafc';
            e.currentTarget.style.borderColor = '#e2e8f0';
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M19 12H5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M12 19L5 12L12 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Zurück zur Übersicht
        </button>
      </div>

      {/* Header */}
      <div style={{
        background: 'white',
        borderRadius: '12px',
        padding: '24px 32px',
        border: '1px solid #e5e7eb',
        marginBottom: '32px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ fontSize: '22px', color: '#111827', marginBottom: '8px', fontWeight: '600' }}>
              {selectedAnfrage.personalData?.firmenname || 'Unbekanntes Unternehmen'}
            </h1>
            <p style={{ fontSize: '15px', color: '#111827', margin: '0 0 6px 0', fontWeight: '600' }}>
              {selectedAnfrage.campaignName || 'Unbekannte Kampagne'}
            </p>
            <p style={{ fontSize: '14px', color: '#6b7280' }}>
              Eingereicht am {formatDate(selectedAnfrage.timestamp)}
            </p>
          </div>

          <div style={{
            padding: '8px 16px',
            backgroundColor: statusColors.bg,
            color: statusColors.text,
            borderRadius: '6px',
            fontSize: '14px',
            fontWeight: '500',
            border: '1px solid ' + statusColors.border
          }}>
            {status}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '3fr 260px', gap: '32px' }}>
        {/* Hauptbereich */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Kampagnen-Übersicht */}
          <div style={{
            background: 'white',
            borderRadius: '12px',
            padding: '32px',
            border: '1px solid #e5e7eb'
          }}>
            <h2 style={{ fontSize: '20px', color: '#111827', marginBottom: '24px' }}>
              Kampagnen-Übersicht
            </h2>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px', marginBottom: '32px' }}>
              <div style={{
                padding: '16px',
                backgroundColor: '#fafafa',
                borderRadius: '8px',
                border: '1px solid #e5e7eb'
              }}>
                <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '6px' }}>
                  Gesamtkosten
                </div>
                <div style={{ fontSize: '18px', color: '#111827', fontWeight: '600' }}>
                  {formatNumber(selectedAnfrage.gesamtKosten || 0)} €
                </div>
              </div>

              <div style={{
                padding: '16px',
                backgroundColor: '#fafafa',
                borderRadius: '8px',
                border: '1px solid #e5e7eb'
              }}>
                <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '6px' }}>
                  Erwartete Kontakte
                </div>
                <div style={{ fontSize: '18px', color: '#111827', fontWeight: '600' }}>
                  {formatNumber(selectedAnfrage.erwarteteKontakte || 0)}
                </div>
              </div>

              <div style={{
                padding: '16px',
                backgroundColor: '#fafafa',
                borderRadius: '8px',
                border: '1px solid #e5e7eb'
              }}>
                <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '6px' }}>
                  Preis pro Kontakt
                </div>
                <div style={{ fontSize: '18px', color: '#111827', fontWeight: '600' }}>
                  {(selectedAnfrage.kostenkontakt || 0).toFixed(2).replace('.', ',')} €
                </div>
              </div>
            </div>

            {/* Kampagnen-Details */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '32px', marginBottom: '32px' }}>
              <div>
                <h3 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                  Kampagnen-Art
                </h3>
                <div style={{
                  padding: '16px',
                  backgroundColor: selectedAnfrage.kampagnenModus === 'geteilt' ? '#f0fdf4' : '#f0f9ff',
                  borderRadius: '8px',
                  border: '1px solid ' + (selectedAnfrage.kampagnenModus === 'geteilt' ? '#bbf7d0' : '#bfdbfe')
                }}>
                  <div style={{ fontSize: '14px', color: '#111827', fontWeight: '600', marginBottom: '4px' }}>
                    {selectedAnfrage.kampagnenModus === 'geteilt' ? 'Geteilte Kampagne' : 'Individuelle Kampagne'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>
                    {selectedAnfrage.kampagnenModus === 'geteilt' ? 
                      'Kostenersparnis durch geteilte Zielgruppe' : 
                      'Maßgeschneiderte Zielgruppendefinition'}
                  </div>
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                  Platzierung
                </h3>
                <div style={{
                  padding: '16px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0'
                }}>
                  <div style={{ fontSize: '14px', color: '#111827', fontWeight: '600', marginBottom: '4px' }}>
                    {selectedAnfrage.selectedPlacement === 'premium' ? 'Premium-Platzierung (ganze Seite)' : 
                     selectedAnfrage.selectedPlacement === 'standard' ? 'Standard-Platzierung (1/3 Seite)' :
                     selectedAnfrage.selectedPlacement === 'sidebar' ? 'Seitliche Platzierung' :
                     selectedAnfrage.selectedPlacement && selectedAnfrage.selectedPlacement.startsWith('header-') ? 'Geteilte Platzierung' : 'Unbekannte Platzierung'}
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280' }}>
                    {selectedAnfrage.selectedPlacement === 'premium' ? 'Maximale Sichtbarkeit' : 
                     selectedAnfrage.selectedPlacement === 'standard' ? 'Optimales Preis-Leistungs-Verhältnis' :
                     selectedAnfrage.selectedPlacement === 'sidebar' ? 'Kontinuierliche Präsenz' :
                     selectedAnfrage.selectedPlacement && selectedAnfrage.selectedPlacement.startsWith('header-') ? 'Kosteneffiziente Option' : ''}
                  </div>
                </div>
              </div>
            </div>


          </div>

          {/* Kundendaten */}
          <div style={{
            background: 'white',
            borderRadius: '12px',
            padding: '32px',
            border: '1px solid #e5e7eb'
          }}>
            <h2 style={{ fontSize: '20px', color: '#111827', marginBottom: '24px' }}>
              Kundendaten
            </h2>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '32px' }}>
              {/* Ansprechpartner */}
              <div>
                <h3 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                  Ansprechpartner
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Name:</div>
                    <div style={{ fontSize: '14px', color: '#111827', fontWeight: '500' }}>
                      {(selectedAnfrage.personalData?.vorname || '') + ' ' + (selectedAnfrage.personalData?.nachname || '') || 'Nicht angegeben'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Position:</div>
                    <div style={{ fontSize: '14px', color: '#111827' }}>
                      {selectedAnfrage.personalData?.position || 'Nicht angegeben'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>E-Mail:</div>
                    <div style={{ fontSize: '14px', color: '#3b82f6', fontWeight: '500' }}>
                      {selectedAnfrage.personalData?.email || selectedAnfrage.userEmail || 'Nicht angegeben'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Telefon:</div>
                    <div style={{ fontSize: '14px', color: '#111827' }}>
                      {selectedAnfrage.personalData?.telefon || 'Nicht angegeben'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Unternehmen */}
              <div>
                <h3 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                  Unternehmen
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Firmenname:</div>
                    <div style={{ fontSize: '14px', color: '#111827', fontWeight: '500' }}>
                      {selectedAnfrage.personalData?.firmenname || 'Nicht angegeben'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Branche:</div>
                    <div style={{ fontSize: '14px', color: '#111827' }}>
                      {selectedAnfrage.personalData?.branche || 'Nicht angegeben'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Website:</div>
                    <div style={{ fontSize: '14px', color: '#3b82f6' }}>
                      {selectedAnfrage.personalData?.website || 'Nicht angegeben'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>User-ID:</div>
                    <div style={{ fontSize: '12px', color: '#7c3aed', fontFamily: 'monospace' }}>
                      {selectedAnfrage.userId || 'Unbekannt'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Zusätzliche Informationen */}
            {selectedAnfrage.personalData?.zusatzinfos && (
              <div style={{ marginTop: '32px' }}>
                <h3 style={{ fontSize: '16px', color: '#111827', marginBottom: '16px' }}>
                  Zusätzliche Informationen
                </h3>
                <div style={{
                  padding: '16px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0'
                }}>
                  <div style={{ fontSize: '14px', color: '#374151', lineHeight: '1.5' }}>
                    {selectedAnfrage.personalData.zusatzinfos}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div style={{
          background: 'white',
          borderRadius: '12px',
          padding: '24px',
          border: '1px solid #e5e7eb',
          height: 'fit-content',
          position: 'sticky',
          top: '0'
        }}>
          <h3 style={{ fontSize: '18px', color: '#111827', marginBottom: '24px' }}>
            Admin-Aktionen
          </h3>

          {/* Status ändern */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '12px' }}>
              Status ändern:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <>
                {/* Annehmen Button */}
                <button
                  onClick={() => updateCampaignStatus('Angenommen')}
                  disabled={isUpdatingStatus}
                  style={{
                    padding: '10px 16px',
                    backgroundColor: isUpdatingStatus ? '#9ca3af' : 
                                   status === 'Angenommen' ? '#10b981' : '#f3f4f6',
                    color: status === 'Angenommen' ? 'white' : 
                           status === 'Abgelehnt' ? '#9ca3af' : '#10b981',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: status === 'Angenommen' ? '600' : '500',
                    cursor: isUpdatingStatus ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s ease',
                    opacity: status === 'Abgelehnt' ? 0.6 : 1,
                    border: status === 'Angenommen' ? '1px solid #bbf7d0' : 
                            status === 'Abgelehnt' ? '1px solid #d1d5db' : '1px solid #10b981'
                  }}
                  onMouseEnter={function(e) {
                    if (!isUpdatingStatus) {
                      if (status === 'Angenommen') {
                        e.currentTarget.style.backgroundColor = '#059669';
                      } else {
                        e.currentTarget.style.backgroundColor = '#dcfce7';
                        e.currentTarget.style.color = '#166534';
                        e.currentTarget.style.borderColor = '#bbf7d0';
                      }
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.opacity = '1';
                    }
                  }}
                  onMouseLeave={function(e) {
                    if (!isUpdatingStatus) {
                      if (status === 'Angenommen') {
                        e.currentTarget.style.backgroundColor = '#10b981';
                        e.currentTarget.style.color = 'white';
                        e.currentTarget.style.borderColor = '#bbf7d0';
                      } else if (status === 'Abgelehnt') {
                        e.currentTarget.style.backgroundColor = '#f3f4f6';
                        e.currentTarget.style.color = '#9ca3af';
                        e.currentTarget.style.borderColor = '#d1d5db';
                        e.currentTarget.style.opacity = '0.6';
                      } else {
                        e.currentTarget.style.backgroundColor = '#f3f4f6';
                        e.currentTarget.style.color = '#10b981';
                        e.currentTarget.style.borderColor = '#10b981';
                      }
                      e.currentTarget.style.transform = 'translateY(0px)';
                    }
                  }}
                >
                  {isUpdatingStatus && status !== 'Angenommen' ? 'Lädt...' : '✓ Annehmen'}
                </button>

                {/* Ablehnen Button */}
                <button
                  onClick={() => updateCampaignStatus('Abgelehnt')}
                  disabled={isUpdatingStatus}
                  style={{
                    padding: '10px 16px',
                    backgroundColor: isUpdatingStatus ? '#9ca3af' : 
                                   status === 'Abgelehnt' ? '#ef4444' : '#f3f4f6',
                    color: status === 'Abgelehnt' ? 'white' : 
                           status === 'Angenommen' ? '#9ca3af' : '#ef4444',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: status === 'Abgelehnt' ? '600' : '500',
                    cursor: isUpdatingStatus ? 'not-allowed' : 'pointer',
                    transition: 'all 0.2s ease',
                    opacity: status === 'Angenommen' ? 0.6 : 1,
                    border: status === 'Abgelehnt' ? '1px solid #fecaca' : 
                            status === 'Angenommen' ? '1px solid #d1d5db' : '1px solid #ef4444'
                  }}
                  onMouseEnter={function(e) {
                    if (!isUpdatingStatus) {
                      if (status === 'Abgelehnt') {
                        e.currentTarget.style.backgroundColor = '#dc2626';
                      } else {
                        e.currentTarget.style.backgroundColor = '#fee2e2';
                        e.currentTarget.style.color = '#dc2626';
                        e.currentTarget.style.borderColor = '#fecaca';
                      }
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.opacity = '1';
                    }
                  }}
                  onMouseLeave={function(e) {
                    if (!isUpdatingStatus) {
                      if (status === 'Abgelehnt') {
                        e.currentTarget.style.backgroundColor = '#ef4444';
                        e.currentTarget.style.color = 'white';
                        e.currentTarget.style.borderColor = '#fecaca';
                      } else if (status === 'Angenommen') {
                        e.currentTarget.style.backgroundColor = '#f3f4f6';
                        e.currentTarget.style.color = '#9ca3af';
                        e.currentTarget.style.borderColor = '#d1d5db';
                        e.currentTarget.style.opacity = '0.6';
                      } else {
                        e.currentTarget.style.backgroundColor = '#f3f4f6';
                        e.currentTarget.style.color = '#ef4444';
                        e.currentTarget.style.borderColor = '#ef4444';
                      }
                      e.currentTarget.style.transform = 'translateY(0px)';
                    }
                  }}
                >
                  {isUpdatingStatus && status !== 'Abgelehnt' ? 'Lädt...' : '✗ Ablehnen'}
                </button>
              </>
            </div>
          </div>

          {/* Kontakt */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '12px' }}>
              Kundenkontakt:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  backgroundColor: '#f3f4f6',
                  color: '#374151',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: '1px solid #e5e7eb'
                }}
                onMouseEnter={function(e) {
                  e.currentTarget.style.backgroundColor = '#e5e7eb';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={function(e) {
                  e.currentTarget.style.backgroundColor = '#f3f4f6';
                  e.currentTarget.style.transform = 'translateY(0px)';
                }}
                onClick={function() {
                  var email = selectedAnfrage.personalData?.email || selectedAnfrage.userEmail;
                  if (email) {
                    window.location.href = 'mailto:' + email + '?subject=EELOY Kampagnen-Anfrage: ' + (selectedAnfrage.campaignName || '');
                  }
                }}
              >
                📧 E-Mail senden
              </button>
              <button
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  backgroundColor: '#f3f4f6',
                  color: '#374151',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: '1px solid #e5e7eb'
                }}
                onMouseEnter={function(e) {
                  e.currentTarget.style.backgroundColor = '#e5e7eb';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={function(e) {
                  e.currentTarget.style.backgroundColor = '#f3f4f6';
                  e.currentTarget.style.transform = 'translateY(0px)';
                }}
                onClick={function() {
                  var telefon = selectedAnfrage.personalData?.telefon;
                  if (telefon) {
                    window.location.href = 'tel:' + telefon;
                  } else {
                    alert('Keine Telefonnummer hinterlegt');
                  }
                }}
              >
                📞 Anrufen
              </button>
            </div>
          </div>

          {/* Kampagnen-Informationen */}
          <div style={{
            padding: '16px',
            backgroundColor: '#f8fafc',
            borderRadius: '8px',
            border: '1px solid #e2e8f0'
          }}>
            <h4 style={{ fontSize: '14px', color: '#111827', marginBottom: '12px', fontWeight: '600' }}>
              Referenznummer
            </h4>
            <div style={{ 
              fontSize: '12px', 
              color: '#111827', 
              fontFamily: 'monospace',
              wordBreak: 'break-all',
              marginBottom: '16px',
              padding: '8px',
              backgroundColor: '#ffffff',
              borderRadius: '4px',
              border: '1px solid #e5e7eb'
            }}>
              {selectedAnfrage.campaignId || selectedAnfrage.id || selectedAnfrage.campaignName}
            </div>
            
            <h4 style={{ fontSize: '14px', color: '#111827', marginBottom: '8px', fontWeight: '600' }}>
              Eingangsdatum
            </h4>
            <div style={{ fontSize: '12px', color: '#6b7280' }}>
              {formatDate(selectedAnfrage.timestamp)}
            </div>
          </div>

          {/* Anfrage löschen */}
          <div style={{ marginTop: '24px' }}>
            <button
              onClick={deleteCampaign}
              disabled={isDeletingCampaign}
              style={{
                width: '100%',
                padding: '10px 16px',
                backgroundColor: isDeletingCampaign ? '#9ca3af' : '#fee2e2',
                color: isDeletingCampaign ? '#ffffff' : '#dc2626',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: '600',
                cursor: isDeletingCampaign ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
                border: '1px solid ' + (isDeletingCampaign ? '#9ca3af' : '#fecaca'),
                opacity: isDeletingCampaign ? 0.7 : 1
              }}
              onMouseEnter={function(e) {
                if (!isDeletingCampaign) {
                  e.currentTarget.style.backgroundColor = '#fecaca';
                  e.currentTarget.style.borderColor = '#f87171';
                  e.currentTarget.style.color = '#b91c1c';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(239, 68, 68, 0.3)';
                }
              }}
              onMouseLeave={function(e) {
                if (!isDeletingCampaign) {
                  e.currentTarget.style.backgroundColor = '#fee2e2';
                  e.currentTarget.style.borderColor = '#fecaca';
                  e.currentTarget.style.color = '#dc2626';
                  e.currentTarget.style.transform = 'translateY(0px)';
                  e.currentTarget.style.boxShadow = 'none';
                }
              }}
            >
              {isDeletingCampaign ? 'Wird gelöscht...' : 'Anfrage löschen'}
            </button>
            <div style={{ 
              fontSize: '11px', 
              color: '#9ca3af', 
              marginTop: '6px',
              textAlign: 'center',
              lineHeight: '1.3'
            }}>
              Diese Aktion kann nicht rückgängig gemacht werden
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KampagnenAdminPage({ currentUser, setPage }) {
  // Kampagnendaten basierend auf der bestehenden Struktur
  var geplanteCampaigns = [
    {
      id: 1,
      title: 'PRND 01/26',
      startdatum: '15.01.26',
      status: 'Geplant',
      type: 'Standard',
      description: 'Hochwertige Zielgruppe mit attraktiven Konditionen'
    },
    {
      id: 2,
      title: 'PRND 03/26',
      startdatum: '15.03.26',
      status: 'Geplant',
      type: 'Standard',
      description: 'Präzise Zielgruppenansprache mit flexiblen Buchungsoptionen'
    },
    {
      id: 3,
      title: 'PRND 05/26',
      startdatum: '15.05.26',
      status: 'Geplant',
      type: 'Standard',
      description: 'Umfassende Reichweite mit optimiertem Preis-Leistungs-Verhältnis'
    },
    {
      id: 4,
      title: 'PRND 07/26',
      startdatum: '15.07.26',
      status: 'Geplant',
      type: 'Standard',
      description: 'Zielgruppenorientierte Kampagne mit maximaler Flexibilität'
    },
    {
      id: 5,
      title: 'PRND 09/26',
      startdatum: '15.09.26',
      status: 'Geplant',
      type: 'Standard',
      description: 'Exklusive Zielgruppenansprache für anspruchsvolle Kampagnen'
    },
    {
      id: 6,
      title: 'PRND 11/26',
      startdatum: '15.11.26',
      status: 'Geplant',
      type: 'Standard',
      description: 'Breite Zielgruppenabdeckung mit kostengünstigen Konditionen'
    }
  ];

  var getStatusColor = function(status) {
    if (status === 'Aktiv') return { bg: '#dcfce7', text: '#166534' };
    if (status === 'Geplant') return { bg: '#fef3c7', text: '#92400e' };
    if (status === 'Pausiert') return { bg: '#fee2e2', text: '#dc2626' };
    if (status === 'Beendet') return { bg: '#f3f4f6', text: '#6b7280' };
    return { bg: '#f3f4f6', text: '#6b7280' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Kampagnen Liste */}
      <div style={{
        background: 'white',
        borderRadius: '12px',
        padding: '32px',
        border: '1px solid #e5e7eb'
      }}>
        <h3 style={{ fontSize: '20px', color: '#111827', marginBottom: '24px' }}>
          Verfügbare Kampagnen ({geplanteCampaigns.length})
        </h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {geplanteCampaigns.map(function(campaign) {
            var statusColors = getStatusColor(campaign.status);
            
            return React.createElement('div', {
              key: campaign.id,
              style: {
                border: '1px solid #e5e7eb',
                borderRadius: '12px',
                padding: '24px',
                backgroundColor: 'white',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                transition: 'all 0.2s ease'
              },
              onMouseEnter: function(e) {
                e.currentTarget.style.boxShadow = '0 8px 25px rgba(0, 0, 0, 0.15)';
                e.currentTarget.style.borderColor = '#3b82f6';
                e.currentTarget.style.opacity = '0.95';
              },
              onMouseLeave: function(e) {
                e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.1)';
                e.currentTarget.style.borderColor = '#e5e7eb';
                e.currentTarget.style.opacity = '1';
              }
            }, [
              // Header Row
              React.createElement('div', {
                key: 'header',
                style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }
              }, [
                React.createElement('div', {
                  key: 'left'
                }, [
                  React.createElement('h4', {
                    key: 'title',
                    style: { fontSize: '20px', color: '#111827', margin: 0 }
                  }, campaign.title)
                ]),
                React.createElement('div', {
                  key: 'right',
                  style: { display: 'flex', alignItems: 'center', gap: '16px' }
                }, [
                  React.createElement('span', {
                    key: 'status',
                    style: {
                      padding: '6px 12px',
                      fontSize: '12px',
                      backgroundColor: statusColors.bg,
                      color: statusColors.text,
                      borderRadius: '16px',
                      fontWeight: '600'
                    }
                  }, campaign.status)
                ])
              ]),

              // Details
              React.createElement('div', {
                key: 'details',
                style: { marginTop: '12px' }
              }, [
                React.createElement('div', {
                  key: 'startdatum'
                }, [
                  React.createElement('div', {
                    key: 'label',
                    style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                  }, 'Geplantes Startdatum:'),
                  React.createElement('div', {
                    key: 'value',
                    style: { fontSize: '16px', color: '#111827', fontWeight: '600' }
                  }, campaign.startdatum)
                ])
              ])
            ]);
          })}
        </div>
      </div>
    </div>
  );
}

function GeteilteKampagnenPage({ currentUser, setPage }) {
  const [sharedCampaigns, setSharedCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState(null);
  const [formData, setFormData] = useState({
    titel: '',
    marken: [],
    alter: [],
    kundentyp: '',
    regionen: [],
    kontakte: '',
    ersparnis: '',
    beschreibung: '',
    status: 'aktiv',
    maxTeilnehmer: '5',
    aktuelleteilnehmer: '2',
    verfügbareFürKampagnen: []
  });

  // Verfügbare Optionen für die Formulare
  const markenOptionen = ['Mercedes', 'VW', 'Skoda', 'BMW', 'Audi', 'Sonstige'];
  const alterOptionen = ['0-3 Jahre', '4-6 Jahre', '7+ Jahre'];
  const kundentypOptionen = [
    { value: 'privat', label: 'Privatkunden' },
    { value: 'geschaeft', label: 'Geschäftskunden' }
  ];
  const regionenOptionen = ['Bayern', 'Baden-Württemberg', 'Nordrhein-Westfalen', 'Niedersachsen', 'Hessen', 'Sachsen'];
  const statusOptionen = [
    { value: 'aktiv', label: 'Aktiv' },
    { value: 'pausiert', label: 'Pausiert' },
    { value: 'abgelaufen', label: 'Abgelaufen' }
  ];
  const kampagnenOptionen = ['PRND 01/26', 'PRND 03/26', 'PRND 05/26', 'PRND 07/26', 'PRND 09/26', 'PRND 11/26'];

  useEffect(() => {
    loadSharedCampaigns();
  }, []);

  var loadSharedCampaigns = async function() {
    try {
      setLoading(true);
      const authToken = currentUser?.access_token || publicAnonKey;
      
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/shared-campaigns`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.campaigns) {
          setSharedCampaigns(result.campaigns);
          console.log(`Loaded ${result.campaigns.length} shared campaigns`);
        }
      } else {
        console.error('Fehler beim Laden der geteilten Kampagnen:', response.status);
      }
    } catch (error) {
      console.error('Netzwerkfehler beim Laden der geteilten Kampagnen:', error);
    } finally {
      setLoading(false);
    }
  };

  var resetForm = function() {
    setFormData({
      titel: '',
      marken: [],
      alter: [],
      kundentyp: '',
      regionen: [],
      kontakte: '',
      ersparnis: '',
      beschreibung: '',
      status: 'aktiv',
      maxTeilnehmer: '5',
      aktuelleteilnehmer: '2',
      verfügbareFürKampagnen: []
    });
    setEditingCampaign(null);
    setShowCreateForm(false);
  };

  var handleSubmit = async function(e) {
    e.preventDefault();
    
    try {
      const authToken = currentUser?.access_token || publicAnonKey;
      const isEdit = editingCampaign !== null;
      const url = isEdit 
        ? `https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/shared-campaigns/${editingCampaign.id}`
        : `https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/shared-campaigns`;
      
      const response = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify(formData)
      });

      const result = await response.json();

      if (response.ok && result.success) {
        alert(isEdit ? 'Geteilte Kampagne erfolgreich aktualisiert!' : 'Geteilte Kampagne erfolgreich erstellt!');
        resetForm();
        loadSharedCampaigns(); // Reload list
      } else {
        alert('Fehler: ' + (result.error || 'Unbekannter Fehler'));
      }
    } catch (error) {
      console.error('Fehler beim Speichern:', error);
      alert('Netzwerkfehler beim Speichern. Bitte versuchen Sie es erneut.');
    }
  };

  var handleEdit = function(campaign) {
    setFormData({
      titel: campaign.titel,
      marken: campaign.marken || [],
      alter: campaign.alter || [],
      kundentyp: campaign.kundentyp,
      regionen: campaign.regionen || [],
      kontakte: campaign.kontakte.toString(),
      ersparnis: campaign.ersparnis.toString(),
      beschreibung: campaign.beschreibung || '',
      status: campaign.status,
      maxTeilnehmer: campaign.maxTeilnehmer.toString(),
      aktuelleteilnehmer: campaign.aktuelleteilnehmer.toString(),
      verfügbareFürKampagnen: campaign.verfügbareFürKampagnen || []
    });
    setEditingCampaign(campaign);
    setShowCreateForm(true);
  };

  var handleDelete = async function(campaign) {
    if (!confirm(`Möchten Sie die geteilte Kampagne "${campaign.titel}" wirklich löschen?`)) {
      return;
    }

    try {
      const authToken = currentUser?.access_token || publicAnonKey;
      
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-e8826d07/shared-campaigns/${campaign.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });

      const result = await response.json();

      if (response.ok && result.success) {
        alert('Geteilte Kampagne erfolgreich gelöscht!');
        loadSharedCampaigns(); // Reload list
      } else {
        alert('Fehler beim Löschen: ' + (result.error || 'Unbekannter Fehler'));
      }
    } catch (error) {
      console.error('Fehler beim Löschen:', error);
      alert('Netzwerkfehler beim Löschen. Bitte versuchen Sie es erneut.');
    }
  };

  var toggleArrayValue = function(array, value) {
    const index = array.indexOf(value);
    if (index !== -1) {
      return array.filter(function(item) { return item !== value; });
    } else {
      return array.concat([value]);
    }
  };

  var formatDate = function(dateString) {
    return new Date(dateString).toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  var getStatusColor = function(status) {
    if (status === 'aktiv') return { bg: '#dcfce7', text: '#166534' };
    if (status === 'pausiert') return { bg: '#fef3c7', text: '#92400e' };
    if (status === 'abgelaufen') return { bg: '#fee2e2', text: '#dc2626' };
    return { bg: '#f3f4f6', text: '#6b7280' };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

      {/* Create/Edit Form */}
      {showCreateForm && (
        <div style={{
          background: 'white',
          borderRadius: '12px',
          padding: '32px',
          border: '1px solid #e5e7eb'
        }}>
          <h3 style={{ fontSize: '20px', color: '#111827', marginBottom: '24px' }}>
            {editingCampaign ? 'Geteilte Kampagne bearbeiten' : 'Neue geteilte Kampagne erstellen'}
          </h3>
          
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
              {/* Titel */}
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                  Titel *
                </label>
                <input
                  type="text"
                  value={formData.titel}
                  onChange={(e) => setFormData({...formData, titel: e.target.value})}
                  placeholder="z.B. Premium SUVs Bayern"
                  required
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Kundentyp */}
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                  Kundentyp *
                </label>
                <select
                  value={formData.kundentyp}
                  onChange={(e) => setFormData({...formData, kundentyp: e.target.value})}
                  required
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                    backgroundColor: 'white',
                    outline: 'none'
                  }}
                >
                  <option value="">Bitte wählen</option>
                  {kundentypOptionen.map(function(option) {
                    return React.createElement('option', {
                      key: option.value,
                      value: option.value
                    }, option.label);
                  })}
                </select>
              </div>
            </div>

            {/* Marken */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '12px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                Automarken *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                {markenOptionen.map(function(marke) {
                  var isSelected = formData.marken.indexOf(marke) !== -1;
                  return React.createElement('label', {
                    key: marke,
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px',
                      border: '1px solid ' + (isSelected ? '#3b82f6' : '#d1d5db'),
                      borderRadius: '8px',
                      backgroundColor: isSelected ? '#f0f9ff' : 'white',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }
                  }, [
                    React.createElement('input', {
                      key: 'checkbox',
                      type: 'checkbox',
                      checked: isSelected,
                      onChange: function() {
                        setFormData({
                          ...formData,
                          marken: toggleArrayValue(formData.marken, marke)
                        });
                      }
                    }),
                    React.createElement('span', {
                      key: 'label',
                      style: { fontSize: '14px', color: '#111827' }
                    }, marke)
                  ]);
                })}
              </div>
            </div>

            {/* Fahrzeugalter */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '12px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                Fahrzeugalter *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                {alterOptionen.map(function(alter) {
                  var isSelected = formData.alter.indexOf(alter) !== -1;
                  return React.createElement('label', {
                    key: alter,
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px',
                      border: '1px solid ' + (isSelected ? '#3b82f6' : '#d1d5db'),
                      borderRadius: '8px',
                      backgroundColor: isSelected ? '#f0f9ff' : 'white',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }
                  }, [
                    React.createElement('input', {
                      key: 'checkbox',
                      type: 'checkbox',
                      checked: isSelected,
                      onChange: function() {
                        setFormData({
                          ...formData,
                          alter: toggleArrayValue(formData.alter, alter)
                        });
                      }
                    }),
                    React.createElement('span', {
                      key: 'label',
                      style: { fontSize: '14px', color: '#111827' }
                    }, alter)
                  ]);
                })}
              </div>
            </div>

            {/* Regionen */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '12px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                Regionen *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                {regionenOptionen.map(function(region) {
                  var isSelected = formData.regionen.indexOf(region) !== -1;
                  return React.createElement('label', {
                    key: region,
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px',
                      border: '1px solid ' + (isSelected ? '#3b82f6' : '#d1d5db'),
                      borderRadius: '8px',
                      backgroundColor: isSelected ? '#f0f9ff' : 'white',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }
                  }, [
                    React.createElement('input', {
                      key: 'checkbox',
                      type: 'checkbox',
                      checked: isSelected,
                      onChange: function() {
                        setFormData({
                          ...formData,
                          regionen: toggleArrayValue(formData.regionen, region)
                        });
                      }
                    }),
                    React.createElement('span', {
                      key: 'label',
                      style: { fontSize: '14px', color: '#111827' }
                    }, region)
                  ]);
                })}
              </div>
            </div>

            {/* Verfügbar für Kampagnen */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '12px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                Verfügbar für Kampagnen *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                {kampagnenOptionen.map(function(kampagne) {
                  var isSelected = formData.verfügbareFürKampagnen.indexOf(kampagne) !== -1;
                  return React.createElement('label', {
                    key: kampagne,
                    style: {
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px',
                      border: '1px solid ' + (isSelected ? '#10b981' : '#d1d5db'),
                      borderRadius: '8px',
                      backgroundColor: isSelected ? '#f0fdf4' : 'white',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }
                  }, [
                    React.createElement('input', {
                      key: 'checkbox',
                      type: 'checkbox',
                      checked: isSelected,
                      onChange: function() {
                        setFormData({
                          ...formData,
                          verfügbareFürKampagnen: toggleArrayValue(formData.verfügbareFürKampagnen, kampagne)
                        });
                      }
                    }),
                    React.createElement('span', {
                      key: 'label',
                      style: { fontSize: '14px', color: '#111827' }
                    }, kampagne)
                  ]);
                })}
              </div>
              <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px' }}>
                Wählen Sie die Kampagnen aus, für die diese geteilte Kampagne verfügbar sein soll. Sie können mehrere auswählen.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
              {/* Kontakte */}
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                  Kontakte *
                </label>
                <input
                  type="number"
                  value={formData.kontakte}
                  onChange={(e) => setFormData({...formData, kontakte: e.target.value})}
                  placeholder="45000"
                  required
                  min="1000"
                  max="100000"
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Ersparnis */}
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                  Ersparnis (0.0-1.0) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={formData.ersparnis}
                  onChange={(e) => setFormData({...formData, ersparnis: e.target.value})}
                  placeholder="0.25"
                  required
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
              </div>



              {/* Max Teilnehmer */}
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                  Max. Teilnehmer
                </label>
                <input
                  type="number"
                  value={formData.maxTeilnehmer}
                  onChange={(e) => setFormData({...formData, maxTeilnehmer: e.target.value})}
                  placeholder="5"
                  min="1"
                  max="20"
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                    outline: 'none'
                  }}
                />
                <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>
                  Maximale Anzahl Brands für diese Kampagne
                </div>
              </div>

              {/* Status */}
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({...formData, status: e.target.value})}
                  style={{
                    width: '100%',
                    padding: '12px 16px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: '14px',
                    backgroundColor: 'white',
                    outline: 'none'
                  }}
                >
                  {statusOptionen.map(function(option) {
                    return React.createElement('option', {
                      key: option.value,
                      value: option.value
                    }, option.label);
                  })}
                </select>
              </div>
            </div>

            {/* Beschreibung */}
            <div style={{ marginBottom: '32px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', color: '#374151', fontWeight: '500' }}>
                Beschreibung
              </label>
              <textarea
                value={formData.beschreibung}
                onChange={(e) => setFormData({...formData, beschreibung: e.target.value})}
                placeholder="Kurze Beschreibung der geteilten Kampagne..."
                rows="3"
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  fontSize: '14px',
                  resize: 'vertical',
                  outline: 'none'
                }}
              />
            </div>

            {/* Form Actions */}
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={resetForm}
                style={{
                  padding: '12px 24px',
                  backgroundColor: '#f3f4f6',
                  color: '#374151',
                  borderRadius: '8px',
                  fontSize: '14px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: '1px solid #d1d5db'
                }}
              >
                Abbrechen
              </button>
              <button
                type="submit"
                style={{
                  padding: '12px 24px',
                  backgroundColor: '#10b981',
                  color: 'white',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  border: 'none'
                }}
              >
                {editingCampaign ? 'Aktualisieren' : 'Erstellen'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Campaigns List - nur anzeigen wenn kein Create Form aktiv */}
      {!showCreateForm && (
        <div style={{
          background: 'white',
          borderRadius: '12px',
          padding: '32px',
          border: '1px solid #e5e7eb'
        }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <h3 style={{ fontSize: '20px', color: '#111827', margin: 0 }}>
            Bestehende geteilte Zielgruppen ({sharedCampaigns.length})
          </h3>
          
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            style={{
              padding: '10px 20px',
              backgroundColor: showCreateForm ? '#6b7280' : '#3b82f6',
              color: 'white',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={function(e) {
              e.currentTarget.style.backgroundColor = showCreateForm ? '#374151' : '#2563eb';
              e.currentTarget.style.boxShadow = '0 6px 20px rgba(59, 130, 246, 0.4)';
              e.currentTarget.style.opacity = '0.95';
            }}
            onMouseLeave={function(e) {
              e.currentTarget.style.backgroundColor = showCreateForm ? '#6b7280' : '#3b82f6';
              e.currentTarget.style.boxShadow = 'none';
              e.currentTarget.style.opacity = '1';
            }}
          >
            {showCreateForm ? 'Schließen' : 'Neue Kampagne'}
          </button>
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: '48px' }}>
            <div style={{ fontSize: '16px', color: '#6b7280' }}>
              Geteilte Kampagnen werden geladen...
            </div>
          </div>
        )}

        {!loading && sharedCampaigns.length === 0 && (
          <div style={{ textAlign: 'center', padding: '48px' }}>
            <h4 style={{ fontSize: '18px', color: '#111827', marginBottom: '8px' }}>
              Noch keine geteilten Kampagnen
            </h4>
            <p style={{ fontSize: '14px', color: '#6b7280' }}>
              Erstellen Sie Ihre erste geteilte Kampagne, um Kosteneinsparungen anzubieten.
            </p>
          </div>
        )}

        {!loading && sharedCampaigns.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {sharedCampaigns.map(function(campaign) {
              var statusColors = getStatusColor(campaign.status);
              var ersparnisProzent = Math.round(campaign.ersparnis * 100);
              
              return React.createElement('div', {
                key: campaign.id,
                style: {
                  border: '1px solid #e5e7eb',
                  borderRadius: '12px',
                  padding: '24px',
                  backgroundColor: 'white',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
                  transition: 'all 0.2s ease'
                }
              }, [
                React.createElement('div', {
                  key: 'header',
                  style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }
                }, [
                  React.createElement('div', {
                    key: 'left'
                  }, [
                    React.createElement('div', {
                      key: 'title-row',
                      style: { display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '4px' }
                    }, [
                      React.createElement('h4', {
                        key: 'title',
                        style: { fontSize: '18px', color: '#111827', margin: 0 }
                      }, campaign.titel),
                      React.createElement('span', {
                        key: 'status',
                        style: {
                          padding: '4px 8px',
                          fontSize: '12px',
                          backgroundColor: statusColors.bg,
                          color: statusColors.text,
                          borderRadius: '12px',
                          fontWeight: '600'
                        }
                      }, campaign.status.charAt(0).toUpperCase() + campaign.status.slice(1))
                    ]),
                    React.createElement('p', {
                      key: 'date',
                      style: { fontSize: '14px', color: '#6b7280', margin: 0 }
                    }, 'Erstellt: ' + formatDate(campaign.erstelltAm))
                  ]),
                  React.createElement('div', {
                    key: 'right',
                    style: { display: 'flex', alignItems: 'center', gap: '16px' }
                  }, [
                    React.createElement('div', {
                      key: 'actions',
                      style: { display: 'flex', gap: '8px' }
                    }, [
                      React.createElement('button', {
                        key: 'edit',
                        onClick: function() { handleEdit(campaign); },
                        style: {
                          padding: '6px 12px',
                          backgroundColor: '#f0f9ff',
                          color: '#3b82f6',
                          borderRadius: '6px',
                          fontSize: '12px',
                          cursor: 'pointer',
                          border: '1px solid #bfdbfe'
                        }
                      }, 'Bearbeiten'),
                      React.createElement('button', {
                        key: 'delete',
                        onClick: function() { handleDelete(campaign); },
                        style: {
                          padding: '6px 12px',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          borderRadius: '6px',
                          fontSize: '12px',
                          cursor: 'pointer',
                          border: '1px solid #fecaca'
                        }
                      }, 'Löschen')
                    ])
                  ])
                ]),
                React.createElement('div', {
                  key: 'details',
                  style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '16px' }
                }, [
                  React.createElement('div', {
                    key: 'marken'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Marken:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '14px', color: '#111827' }
                    }, campaign.marken.join(', '))
                  ]),
                  React.createElement('div', {
                    key: 'alter'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Fahrzeugalter:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '14px', color: '#111827' }
                    }, campaign.alter.join(', '))
                  ]),
                  React.createElement('div', {
                    key: 'regionen'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Regionen:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '14px', color: '#111827' }
                    }, campaign.regionen.join(', '))
                  ]),
                  React.createElement('div', {
                    key: 'kontakte'
                  }, [
                    React.createElement('div', {
                      key: 'label',
                      style: { fontSize: '12px', color: '#6b7280', marginBottom: '4px' }
                    }, 'Kontakte:'),
                    React.createElement('div', {
                      key: 'value',
                      style: { fontSize: '14px', color: '#111827' }
                    }, formatNumber(campaign.kontakte))
                  ])
                ]),
                React.createElement('div', {
                  key: 'campaigns',
                  style: { marginBottom: '16px' }
                }, [
                  React.createElement('div', {
                    key: 'label',
                    style: { fontSize: '12px', color: '#6b7280', marginBottom: '8px' }
                  }, 'Verfügbar für Kampagnen:'),
                  React.createElement('div', {
                    key: 'value',
                    style: { display: 'flex', flexWrap: 'wrap', gap: '6px' }
                  }, (campaign.verfügbareFürKampagnen || []).map(function(kampagne) {
                    return React.createElement('span', {
                      key: kampagne,
                      style: {
                        padding: '4px 8px',
                        fontSize: '11px',
                        backgroundColor: '#f0fdf4',
                        color: '#166534',
                        borderRadius: '12px',
                        border: '1px solid #bbf7d0',
                        fontWeight: '600'
                      }
                    }, kampagne);
                  }))
                ]),
                React.createElement('div', {
                  key: 'bottom',
                  style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }
                }, [
                  React.createElement('div', {
                    key: 'description',
                    style: { fontSize: '14px', color: '#6b7280', fontStyle: 'italic' }
                  }, campaign.beschreibung || 'Keine Beschreibung'),
                  React.createElement('div', {
                    key: 'participants',
                    style: { fontSize: '12px', color: '#6b7280' }
                  }, campaign.aktuelleteilnehmer + ' / ' + campaign.maxTeilnehmer + ' Teilnehmer')
                ])
              ]);
            })}
          </div>
        )}
      </div>
      )}
    </div>
  );
}

export default App;