package services

import (
	"context"
	"errors"
	"log"
	"net"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"

	"backend/src/models"
)

const (
	jwtIssuer         = "osint-api"
	jwtTokenTTL       = 24 * time.Hour
	loginQueryLimit   = 5 * time.Second
	registerLimit     = 10 * time.Second
	maxAccountsPerIP  = 2
	minUsernameLength = 3
	minPasswordBytes  = 4
	maxPasswordBytes  = 72
)

// ErrInvalidCredentials se devuelve cuando el usuario no existe o la
// contraseña no coincide. No se distingue entre ambos casos.
var ErrInvalidCredentials = errors.New("credenciales inválidas")

var (
	ErrInvalidRegistration = errors.New("datos de registro inválidos")
	ErrInvalidClientIP     = errors.New("no se pudo determinar una IP válida")
	ErrRegistrationLimit   = errors.New("límite de cuentas por IP alcanzado")
	ErrUsernameTaken       = errors.New("el nombre de usuario ya existe")
	ErrProfileNotFound     = errors.New("perfil no encontrado")
)

type authClaims struct {
	Username string `json:"username"`
	jwt.RegisteredClaims
}

// AuthService valida credenciales y emite/verifica los JWT de la API.
type AuthService struct {
	db     *pgxpool.Pool
	secret string
}

func NewAuthService(db *pgxpool.Pool, secret string) *AuthService {
	return &AuthService{db: db, secret: secret}
}

// EnsureRegistrationSchema crea las estructuras necesarias para el registro.
func EnsureRegistrationSchema(ctx context.Context, db *pgxpool.Pool) error {
	statements := []string{
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT ''`,
		`CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users (username)`,
		`CREATE TABLE IF NOT EXISTS account_creation_limits (
			ip inet PRIMARY KEY,
			account_count smallint NOT NULL CHECK (account_count BETWEEN 1 AND 2)
		)`,
	}

	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	for _, statement := range statements {
		if _, err := tx.Exec(ctx, statement); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

// Register crea un usuario y reserva su cupo por IP en la misma transacción.
func (s *AuthService) Register(
	ctx context.Context,
	name, username, password, clientIP string,
) (models.LoginUser, error) {
	name = strings.TrimSpace(name)
	if strings.IndexFunc(username, unicode.IsSpace) >= 0 {
		return models.LoginUser{}, ErrInvalidRegistration
	}
	username = strings.TrimSpace(username)
	usernameLength := utf8.RuneCountInString(username)
	if name == "" || usernameLength < minUsernameLength || usernameLength > 64 ||
		utf8.RuneCountInString(name) > 120 ||
		len(password) < minPasswordBytes || len(password) > maxPasswordBytes {
		return models.LoginUser{}, ErrInvalidRegistration
	}

	ip := net.ParseIP(strings.TrimSpace(clientIP))
	if ip == nil {
		return models.LoginUser{}, ErrInvalidClientIP
	}

	passwordHash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return models.LoginUser{}, err
	}

	ctx, cancel := context.WithTimeout(ctx, registerLimit)
	defer cancel()

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return models.LoginUser{}, err
	}
	defer tx.Rollback(ctx)

	var count int
	err = tx.QueryRow(ctx, `
		INSERT INTO account_creation_limits (ip, account_count)
		VALUES ($1::inet, 1)
		ON CONFLICT (ip) DO UPDATE
		SET account_count = account_creation_limits.account_count + 1
		WHERE account_creation_limits.account_count < $2
		RETURNING account_count
	`, ip.String(), maxAccountsPerIP).Scan(&count)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.LoginUser{}, ErrRegistrationLimit
	}
	if err != nil {
		return models.LoginUser{}, err
	}

	var user models.LoginUser
	err = tx.QueryRow(ctx, `
		INSERT INTO users (uuid, name, username, password)
		VALUES (gen_random_uuid()::text, $1, $2, $3)
		RETURNING uuid::text, name, username
	`, name, username, string(passwordHash)).Scan(&user.UUID, &user.Name, &user.Username)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return models.LoginUser{}, ErrUsernameTaken
		}
		return models.LoginUser{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return models.LoginUser{}, err
	}

	return user, nil
}

// Authenticate comprueba usuario y contraseña contra la tabla users.
func (s *AuthService) Authenticate(ctx context.Context, username, password string) (models.LoginUser, error) {
	username = strings.TrimSpace(username)
	if username == "" || password == "" {
		return models.LoginUser{}, ErrInvalidCredentials
	}

	ctx, cancel := context.WithTimeout(ctx, loginQueryLimit)
	defer cancel()

	var user models.LoginUser
	var passwordHash string
	err := s.db.QueryRow(ctx,
		`SELECT uuid::text, COALESCE(name, ''), username, password FROM users WHERE username = $1`,
		username,
	).Scan(&user.UUID, &user.Name, &user.Username, &passwordHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.LoginUser{}, ErrInvalidCredentials
	}
	if err != nil {
		return models.LoginUser{}, err
	}
	if bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(password)) != nil {
		return models.LoginUser{}, ErrInvalidCredentials
	}

	return user, nil
}

// GetProfile devuelve los datos básicos del usuario identificado por el JWT.
func (s *AuthService) GetProfile(ctx context.Context, uuid string) (models.LoginUser, error) {
	ctx, cancel := context.WithTimeout(ctx, loginQueryLimit)
	defer cancel()

	var user models.LoginUser
	err := s.db.QueryRow(ctx,
		`SELECT uuid::text, COALESCE(name, ''), username FROM users WHERE uuid::text = $1`,
		uuid,
	).Scan(&user.UUID, &user.Name, &user.Username)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.LoginUser{}, ErrProfileNotFound
	}
	if err != nil {
		return models.LoginUser{}, err
	}

	return user, nil
}

// IssueToken firma un JWT con el usuario autenticado.
func (s *AuthService) IssueToken(user models.LoginUser) (string, time.Time, error) {
	now := time.Now().UTC()
	expiresAt := now.Add(jwtTokenTTL)

	claims := authClaims{
		Username: user.Username,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    jwtIssuer,
			Subject:   user.UUID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
		},
	}

	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(s.secret))
	if err != nil {
		return "", time.Time{}, err
	}

	return token, expiresAt, nil
}

// ValidateToken comprueba la firma, el emisor y la vigencia del JWT y
// devuelve el uuid y el usuario del token.
func (s *AuthService) ValidateToken(tokenString string) (string, string, error) {
	claims := &authClaims{}
	token, err := jwt.ParseWithClaims(
		tokenString,
		claims,
		func(token *jwt.Token) (any, error) {
			if token.Method != jwt.SigningMethodHS256 {
				return nil, errors.New("método de firma JWT inválido")
			}
			return []byte(s.secret), nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(jwtIssuer),
		jwt.WithIssuedAt(),
	)
	if err != nil {
		log.Printf("Token JWT rechazado: %v", err)
		return "", "", err
	}
	if token == nil || !token.Valid || claims.Subject == "" || claims.Username == "" {
		return "", "", errors.New("token JWT inválido")
	}

	return claims.Subject, claims.Username, nil
}
