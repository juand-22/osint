package routes

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"

	"backend/src/config"
	"backend/src/controllers"
	"backend/src/middlewares"
	"backend/src/services"
)

// New arma el router de Gin con todas las rutas de la API.
func New(db *pgxpool.Pool, cfg config.Config) (*gin.Engine, error) {
	router := gin.New()
	if err := router.SetTrustedProxies([]string{"127.0.0.1", "::1"}); err != nil {
		return nil, err
	}
	router.Use(gin.Recovery(), middlewares.Logging(), middlewares.CORS(), middlewares.ActivityLogs(db))
	if err := services.EnsureActivityLogsSchema(context.Background(), db); err != nil {
		return nil, err
	}

	authService := services.NewAuthService(db, cfg.JWTSecret)
	personasService := services.NewPersonasService(db)
	imageService := services.NewImageService(db, cfg.ImageRoot, cfg.ImageSource, cfg.ImageSQLitePath)
	rucService := services.NewRUCService()
	estudiantesService := services.NewEstudiantesService(db)

	authController := controllers.NewAuthController(authService)
	personasController := controllers.NewPersonasController(personasService)
	imagesController := controllers.NewImagesController(imageService)
	rucController := controllers.NewRUCController(rucService)
	healthController := controllers.NewHealthController(db)
	estudiantesController := controllers.NewEstudiantesController(estudiantesService)
	establecimientosController := controllers.NewEstablecimientosController(db, imagesController)

	api := router.Group("/api")

	public := api.Group("/public")
	public.GET("/health", healthController.Check)
	public.GET("/personas", personasController.List)
	public.GET("/personas/:cedula", personasController.VistaPreviaPorCedula)
	public.GET("/personas/:cedula/familia", personasController.FamiliaPorCedula)
	public.GET("/personas/:cedula/imagen", imagesController.ByPersonaCedula)
	public.GET("/cedulas/:cedula/imagen", imagesController.ByCedula)
	public.GET("/cedulas/:cedula/persona", personasController.ByCedula)
	public.GET("/cedulas/:cedula/ruc", rucController.ByCedula)
	public.GET("/cedulas/:cedula/ruc/informacion", rucController.InfoByCedula)
	public.GET("/cedulas/:cedula/ruc/establecimientos", rucController.EstablishmentsByCedula)
	public.GET("/estudiantes/:identificacion", estudiantesController.ByIdentificacion)
	public.GET("/establecimientos", establecimientosController.Buscar)
	public.GET("/establecimientos/:codigo", establecimientosController.Detalle)
	public.GET("/establecimientos/:codigo/cursos", establecimientosController.Cursos)
	public.GET("/establecimientos/:codigo/docentes", establecimientosController.Docentes)
	public.GET("/cedulas/:cedula/instituciones-docente", establecimientosController.InstitucionesDocente)
	public.GET("/cedulas/:cedula/cupos", establecimientosController.CuposPorCedula)
	public.GET("/establecimientos/:codigo/docentes/:docente/foto", establecimientosController.FotoDocente)
	public.GET("/establecimientos/:codigo/docentes/:docente/ficha", establecimientosController.FichaDocente)
	public.GET("/establecimientos/:codigo/paralelos/:paralelo/estudiantes", establecimientosController.EstudiantesDelParalelo)
	public.GET("/anios-lectivos", establecimientosController.Anios)
	public.GET("/paralelos/:curparCodigo/estudiantes", estudiantesController.ByParalelo)

	protected := api.Group("")
	protected.Use(middlewares.RequireAuth(authService))
	protected.GET("/auth/profile", authController.Profile)
	protected.GET("/health", healthController.Check)
	protected.GET("/personas", personasController.List)
	protected.GET("/personas/:cedula", personasController.VistaPreviaPorCedula)
	protected.GET("/personas/:cedula/familia", personasController.FamiliaPorCedula)
	protected.GET("/personas/:cedula/imagen", imagesController.ByPersonaCedula)
	protected.GET("/cedulas/:cedula/imagen", imagesController.ByCedula)
	protected.GET("/cedulas/:cedula/persona", personasController.ByCedula)
	protected.GET("/cedulas/:cedula/ruc", rucController.ByCedula)
	protected.GET("/cedulas/:cedula/ruc/informacion", rucController.InfoByCedula)
	protected.GET("/cedulas/:cedula/ruc/establecimientos", rucController.EstablishmentsByCedula)
	protected.GET("/estudiantes/:identificacion", estudiantesController.ByIdentificacion)
	protected.GET("/establecimientos", establecimientosController.Buscar)
	protected.GET("/establecimientos/:codigo", establecimientosController.Detalle)
	protected.GET("/establecimientos/:codigo/cursos", establecimientosController.Cursos)
	protected.GET("/establecimientos/:codigo/docentes", establecimientosController.Docentes)
	protected.GET("/cedulas/:cedula/instituciones-docente", establecimientosController.InstitucionesDocente)
	protected.GET("/cedulas/:cedula/cupos", establecimientosController.CuposPorCedula)
	protected.GET("/establecimientos/:codigo/docentes/:docente/foto", establecimientosController.FotoDocente)
	protected.GET("/establecimientos/:codigo/docentes/:docente/ficha", establecimientosController.FichaDocente)
	protected.GET("/establecimientos/:codigo/paralelos/:paralelo/estudiantes", establecimientosController.EstudiantesDelParalelo)
	protected.GET("/anios-lectivos", establecimientosController.Anios)
	protected.GET("/paralelos/:curparCodigo/estudiantes", estudiantesController.ByParalelo)

	return router, nil
}
