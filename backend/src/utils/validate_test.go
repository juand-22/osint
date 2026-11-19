package utils

import "testing"

func TestNormalizeCedula(t *testing.T) {
	tests := []struct {
		name   string
		value  string
		want   string
		wantOK bool
	}{
		{name: "nine digits", value: "123456789", want: "0123456789", wantOK: true},
		{name: "ten digits", value: "0123456789", want: "0123456789", wantOK: true},
		{name: "trim spaces", value: " 123456789 ", want: "0123456789", wantOK: true},
		{name: "invalid length", value: "12345678", wantOK: false},
		{name: "non digits", value: "12345678a", wantOK: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, ok := NormalizeCedula(tt.value)
			if got != tt.want || ok != tt.wantOK {
				t.Fatalf("NormalizeCedula(%q) = (%q, %v), want (%q, %v)", tt.value, got, ok, tt.want, tt.wantOK)
			}
		})
	}
}
