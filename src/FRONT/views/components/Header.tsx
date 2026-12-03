import { useEffect, useRef, useState } from "react";
import { FaBars, FaShoppingCart } from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "./user/AuthContext.tsx";
import { useCart } from "./cart/CartContext.tsx";
import styles from "./header.module.css";
import { isAbortError, useAbortController } from "./shared/useAbortController";
import { apiFetch } from "../lib/apiFetch";
import { readJsonSafely } from "../lib/apiResponse";

function Header() {
  const [open, setOpen] = useState(false);
  const { user, userType, logout, isAuthenticated } = useAuth();
  const { totalItems } = useCart(); // CUU2.1 - contador carrito
  const navigate = useNavigate();
  const [clientCategory, setClientCategory] = useState<string | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const { renew: renewCategoryAbort, abort: abortCategoryAbort } =
    useAbortController();

  const closeMenu = () => {
    setOpen((prev) => {
      if (prev) {
        menuButtonRef.current?.focus();
      }
      return false;
    });
  };

  const toggleMenu = () => {
    setOpen((prev) => {
      const next = !prev;
      if (!next) {
        menuButtonRef.current?.focus();
      }
      return next;
    });
  };

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate("/");
  };
  //determine user type
  const getHomeRoute = () => {
    if (!isAuthenticated) {
      return "/"; // if not authenticated, go to landingPage
    }

    switch (userType) {
      case "admin":
        return "/Admin/HomePageAdmin";
      case "barber":
        return "/Barber/HomePageBarber";
      case "client":
        return "/client/home";
      default:
        return "/";
    }
  };

  useEffect(() => {
    if (!isAuthenticated || userType !== "client" || !user?.codUsuario) {
      setClientCategory(null);
      return;
    }

    const controller = renewCategoryAbort();
    const loadCategory = async () => {
      try {
        const response = await apiFetch(
          `/usuarios/profiles/${user.codUsuario}`,
          {
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          setClientCategory("Sin categoría");
          return;
        }
        const data = await readJsonSafely(response);
        const profile = (data as { data?: { categoriaActual?: { nombreCategoria?: string } } })?.data ?? data;
        const category = (profile as { categoriaActual?: { nombreCategoria?: string } })?.categoriaActual?.nombreCategoria;
        setClientCategory(category || "Sin categoría");
      } catch (error: unknown) {
        if (isAbortError(error)) return;
        setClientCategory("Sin categoría");
      }
    };

    void loadCategory();
    return abortCategoryAbort;
  }, [
    isAuthenticated,
    userType,
    user?.codUsuario,
    renewCategoryAbort,
    abortCategoryAbort,
  ]);
  return (
    <nav>
      <div className={styles.header}>
        {/* logo a la izquierda */}
        <div>
          <Link to={getHomeRoute()} aria-label="Ir al inicio">
            <img
              src="/images/logoBarber.png"
              alt="logo-barber"
              className={styles.logo}
            />
          </Link>
        </div>

        {/* title  */}
        <div className={styles.titleContainer}>
          {/* styles: one on top of the other on mobile, side by side on desktop */}
          <h1 className={styles.title}>Mechas</h1>
          <h1 className={`${styles.title} ${styles.titleSecond}`}>
            Barbershop
          </h1>
        </div>

        {/* right button */}
        <div className={styles.menuButton}>
          {isAuthenticated && userType === "client" && (
            <Link to="/client/cart" className={styles.cartButton} aria-label="Carrito">
              <FaShoppingCart />
              {totalItems > 0 && <span className={styles.cartBadge}>{totalItems}</span>}
            </Link>
          )}
          <button
            className={styles.button}
            onClick={toggleMenu}
            aria-label={open ? "Cerrar menu" : "Abrir menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            type="button"
            ref={menuButtonRef}
          >
            <FaBars />
          </button>
        </div>
      </div>

      {/* sidebar */}
      <aside
        id="mobile-menu"
        className={`${styles.sidebar} ${
          open ? styles.sidebarOpen : styles.sidebarClosed
        }`}
        aria-hidden={!open}
      >
        <div className={styles.sidebarContent}>
          <div className={styles.sidebarHeader}>
            <span className={styles.sidebarTitle}>Menu</span>
            <button
              type="button"
              className={styles.closeButton}
              onClick={closeMenu}
              aria-label="Cerrar menu"
            >
              X
            </button>
          </div>

          <div className={styles.sidebarBody}>
            {!isAuthenticated ? (
              <nav className={styles.navSection} aria-label="Autenticacion">
                <ul className={styles.menuList}>
                  <li className={styles.menuItem}>
                    <Link
                      to="/login"
                      onClick={closeMenu}
                      className={styles.menuLink}
                    >
                      <span className={styles.menuLabel}>Iniciar Sesión</span>
                    </Link>
                  </li>
                  <li className={styles.menuItem}>
                    <Link
                      to="/signUp"
                      onClick={closeMenu}
                      className={styles.menuLink}
                    >
                      <span className={styles.menuLabel}>Registrarse</span>
                    </Link>
                  </li>
                </ul>
              </nav>
            ) : (
              <>
                <div className={styles.userCard}>
                  <span className={styles.userName}>
                    Bienvenido, {user?.nombre || user?.email}
                  </span>
                  <span className={styles.userMeta}>
                    {userType === "client"
                      ? `Categoría: ${clientCategory || "Sin categoría"}`
                      : `Tipo: ${userType}`}
                  </span>
                </div>

                <nav className={styles.navSection} aria-label="Navegacion">
                  <ul className={styles.menuList}>
                    {userType === "client" && (
                      <>
                        <li className={styles.menuItem}>
                          <Link
                            to="/client/home"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/home.png"
                              alt="Inicio"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>Inicio</span>
                          </Link>
                        </li>
                        <li className={styles.menuItem}>
                          <Link
                            to="/client/profile"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/user.png"
                              alt="Mi Perfil"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>Mi Perfil</span>
                          </Link>
                        </li>
                        <li className={styles.menuItem}>
                          <Link
                            to="/client/appointments"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/calendar.png"
                              alt="Mis Turnos"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>Mis Turnos</span>
                          </Link>
                        </li>
                        <li className={styles.menuItem}>
                          <Link
                            to="/client/orders"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/calendar.png"
                              alt="Mis Pedidos"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>Mis Pedidos</span>
                          </Link>
                        </li>
                      </>
                    )}

                    {userType === "barber" && (
                      <>
                        <li className={styles.menuItem}>
                          <Link
                            to="/Barber/HomePageBarber"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/home.png"
                              alt="Inicio"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>Inicio</span>
                          </Link>
                        </li>
                        <li className={styles.menuItem}>
                          <Link
                            to="/Barber/MyAppointments"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/calendar.png"
                              alt="Mis Turnos"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>Mis turnos</span>
                          </Link>
                        </li>
                        <li className={styles.menuItem}>
                          <Link
                            to="/Barber/myAvailability"
                            onClick={closeMenu}
                            className={styles.menuLink}
                          >
                            <img
                              src="/images/calendar.png"
                              alt="Mis Ausencias"
                              className={styles.menuIcon}
                            />
                            <span className={styles.menuLabel}>
                              Mis Ausencias
                            </span>
                          </Link>
                        </li>
                      </>
                    )}

                    {userType === "admin" && (
                      <li className={styles.menuItem}>
                        <Link
                          to="/Admin/HomePageAdmin"
                          onClick={closeMenu}
                          className={styles.menuLink}
                        >
                          <img
                            src="/images/home.png"
                            alt="Inicio"
                            className={styles.menuIcon}
                          />
                          <span className={styles.menuLabel}>Inicio</span>
                        </Link>
                      </li>
                    )}
                  </ul>
                </nav>
              </>
            )}
          </div>

          {isAuthenticated && (
            <div className={styles.sidebarFooter}>
              <button
                className={styles.logoutButton}
                onClick={handleLogout}
                type="button"
              >
                <img
                  src="/images/logOut.png"
                  alt="Cerrar Sesión"
                  className={styles.menuIcon}
                />
                <span className={styles.menuLabel}>Cerrar Sesión</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {open && (
        <div
          className={styles.overlay}
          onClick={closeMenu}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") closeMenu();
          }}
          role="button"
          tabIndex={0}
          aria-label="Cerrar menú"
        />
      )}
    </nav>
  );
}

export default Header;
