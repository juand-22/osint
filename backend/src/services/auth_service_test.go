package services

import (
	"context"
	"errors"
	"strings"
	"testing"
)

func TestRegisterRejectsInvalidInputBeforeDatabaseAccess(t *testing.T) {
	service := NewAuthService(nil, "")

	tests := []struct {
		name     string
		fullName string
		username string
		password string
		clientIP string
	}{
		{name: "empty name", username: "user", password: "password1", clientIP: "192.0.2.1"},
		{name: "long username", fullName: "Name", username: strings.Repeat("u", 65), password: "password1", clientIP: "192.0.2.1"},
		{name: "short username", fullName: "Name", username: "us", password: "password1", clientIP: "192.0.2.1"},
		{name: "username with spaces", fullName: "Name", username: "user name", password: "password1", clientIP: "192.0.2.1"},
		{name: "short password", fullName: "Name", username: "user", password: "abc", clientIP: "192.0.2.1"},
		{name: "bcrypt password limit", fullName: "Name", username: "user", password: strings.Repeat("p", 73), clientIP: "192.0.2.1"},
		{name: "invalid IP", fullName: "Name", username: "user", password: "password1", clientIP: "not-an-ip"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			_, err := service.Register(
				context.Background(),
				test.fullName,
				test.username,
				test.password,
				test.clientIP,
			)
			if test.clientIP == "not-an-ip" {
				if !errors.Is(err, ErrInvalidClientIP) {
					t.Fatalf("Register() error = %v, want %v", err, ErrInvalidClientIP)
				}
				return
			}
			if !errors.Is(err, ErrInvalidRegistration) {
				t.Fatalf("Register() error = %v, want %v", err, ErrInvalidRegistration)
			}
		})
	}
}
