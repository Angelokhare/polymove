import React, { useState, useEffect, useRef } from 'react';
import { Home, Search, Radio, Menu } from 'lucide-react';

interface BottomNavigationProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onSearchToggle?: (show: boolean) => void;
  breakpoint?: number; // Allow custom breakpoint, default 650
}

const BottomNavigation: React.FC<BottomNavigationProps> = ({ 
  currentPath, 
  onNavigate,
  onSearchToggle,
  breakpoint = 650 
}) => {
  const [isVisible, setIsVisible] = useState(true);
  const [searchActive, setSearchActive] = useState(false);
  const lastScrollY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    const handleScroll = () => {
      if (!ticking.current) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;

          if (currentScrollY > lastScrollY.current && currentScrollY > 80) {
            setIsVisible(false);
          } else if (currentScrollY < lastScrollY.current) {
            setIsVisible(true);
          }

          lastScrollY.current = currentScrollY;
          ticking.current = false;
        });

        ticking.current = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Reset on resize
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > breakpoint) {
        setSearchActive(false);
        const mainLayout = document.querySelector('.main-layout') as HTMLElement;
        const mainLayoutSub = document.querySelector('.main-layout-sub') as HTMLElement;
        const searchContainer = document.querySelector('.search-container') as HTMLElement;
        
        if (mainLayout) mainLayout.style.display = 'flex';
        if (mainLayoutSub) mainLayoutSub.style.display = 'flex';
        if (searchContainer) searchContainer.style.display = 'flex';
        if (onSearchToggle) onSearchToggle(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [onSearchToggle, breakpoint]);

  const focusSearchInput = () => {
    // Try multiple times with increasing delays to ensure focus works on all devices
    const attemptFocus = (attempts: number = 0) => {
      const searchInput = document.querySelector('.search-input') as HTMLInputElement;
      
      if (searchInput && attempts < 5) {
        // Make sure the input is visible and enabled
        searchInput.style.visibility = 'visible';
        searchInput.style.pointerEvents = 'auto';
        searchInput.disabled = false;
        
        // Focus and position cursor
        searchInput.focus();
        searchInput.setSelectionRange(0, 0);
        
        // Verify focus worked, if not try again
        setTimeout(() => {
          if (document.activeElement !== searchInput) {
            attemptFocus(attempts + 1);
          }
        }, 50);
      }
    };
    
    attemptFocus();
  };

  const handleSearchClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const newSearchState = !searchActive;
    setSearchActive(newSearchState);
    
    if (newSearchState) {
      // Show search, hide main content
      const mainLayout = document.querySelector('.main-layout') as HTMLElement;
      const mainLayoutSub = document.querySelector('.main-layout-sub') as HTMLElement;
      const searchContainer = document.querySelector('.search-container') as HTMLElement;
      
      if (mainLayout) mainLayout.style.display = 'none';
      if (mainLayoutSub) mainLayoutSub.style.display = 'none';
      if (searchContainer) {
        searchContainer.style.display = 'flex';
        searchContainer.style.visibility = 'visible';
      }
      
      // Callback first
      if (onSearchToggle) onSearchToggle(true);
      
      // Focus with multiple fallback attempts
      requestAnimationFrame(() => {
        focusSearchInput();
      });
      
      // Additional fallback after a short delay
      setTimeout(() => {
        focusSearchInput();
      }, 100);
      
      // Final fallback
      setTimeout(() => {
        focusSearchInput();
      }, 300);
      
    } else {
      // Closing search
      const mainLayout = document.querySelector('.main-layout') as HTMLElement;
      const mainLayoutSub = document.querySelector('.main-layout-sub') as HTMLElement;
      const searchContainer = document.querySelector('.search-container') as HTMLElement;
      
      if (mainLayout) mainLayout.style.display = 'flex';
      if (mainLayoutSub) mainLayoutSub.style.display = 'flex';
      if (searchContainer && window.innerWidth <= breakpoint) {
        searchContainer.style.display = 'none';
      }
      
      if (onSearchToggle) onSearchToggle(false);
    }
  };

  const handleHomeClick = () => {
    const mainLayout = document.querySelector('.main-layout') as HTMLElement;
    const mainLayoutSub = document.querySelector('.main-layout-sub') as HTMLElement;
    const searchContainer = document.querySelector('.search-container') as HTMLElement;
    
    if (mainLayout) mainLayout.style.display = 'flex';
    if (mainLayoutSub) mainLayoutSub.style.display = 'flex';
    if (searchContainer && window.innerWidth <= breakpoint) {
      searchContainer.style.display = 'none';
    }
    
    setSearchActive(false);
    onNavigate('/');
    
    if (onSearchToggle) onSearchToggle(false);
  };

  const navItems = [
    { 
      icon: Home, 
      label: 'Home', 
      path: '/', 
      disabled: false,
      onClick: handleHomeClick 
    },
    { 
      icon: Search, 
      label: 'Search', 
      path: '/search', 
      disabled: false,
      onClick: handleSearchClick 
    },
    { 
      icon: Radio, 
      label: 'Live', 
      path: '/live', 
      disabled: true,
      onClick: null 
    },
    { 
      icon: Menu, 
      label: 'More', 
      path: null, 
      disabled: true,
      onClick: null 
    }
  ];

  const handleNavClick = (item: typeof navItems[0], e: React.MouseEvent) => {
    if (item.disabled) return;
    
    if (item.onClick) {
      item.onClick(e);
    } else if (item.path) {
      const mainLayout = document.querySelector('.main-layout') as HTMLElement;
      const mainLayoutSub = document.querySelector('.main-layout-sub') as HTMLElement;
      const searchContainer = document.querySelector('.search-container') as HTMLElement;
      
      if (mainLayout) mainLayout.style.display = 'flex';
      if (mainLayoutSub) mainLayoutSub.style.display = 'flex';
      if (searchContainer && window.innerWidth <= breakpoint) {
        searchContainer.style.display = 'none';
      }
      
      setSearchActive(false);
      onNavigate(item.path);
      
      if (onSearchToggle) onSearchToggle(false);
    }
  };

  const isActive = (item: typeof navItems[0]) => {
    if (item.label === 'Search') return searchActive;
    if (!item.path) return false;
    
    // Special handling for Home
    if (item.path === '/') {
      // Home is active if we're NOT in search mode AND we're on:
      // 1. Home page
      // 2. Any category page (trending, crypto, sport, etc.)
      // 3. Any market detail page (/market/...)
      const isOnHome = currentPath === '/' || currentPath === '/trending';
      const isOnCategory = ['/crypto', '/sport', '/politics', '/tech', '/finance', '/economy'].includes(currentPath);
      const isOnMarketPage = currentPath.startsWith('/market/');
      
      return (isOnHome || isOnCategory || isOnMarketPage) && !searchActive;
    }
    
    return currentPath === item.path && !searchActive;
  };

  return (
    <nav className={`bottom-nav ${isVisible ? 'bottom-nav-visible' : 'bottom-nav-hidden'}`}>
      {navItems.map((item, index) => {
        const Icon = item.icon;
        const active = isActive(item);
        
        return (
          <button
            key={index}
            className={`bottom-nav-item ${active ? 'active' : ''} ${item.disabled ? 'disabled' : ''}`}
            onClick={(e) => handleNavClick(item, e)}
            disabled={item.disabled}
            type="button"
          >
            <Icon className="bottom-nav-icon" size={24} strokeWidth={2} />
            <span className="bottom-nav-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};

export default BottomNavigation;