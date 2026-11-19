package services

import (
	"reflect"
	"testing"
)

func TestCedulaLookupValues(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  []string
	}{
		{name: "nine digits", input: "123456789", want: []string{"0123456789", "123456789"}},
		{name: "ten digits with leading zero", input: "0123456789", want: []string{"0123456789", "123456789"}},
		{name: "ten digits without leading zero", input: "1712345678", want: []string{"1712345678"}},
		{name: "invalid value", input: "1234", want: []string{}},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := cedulaLookupValues(test.input); !reflect.DeepEqual(got, test.want) {
				t.Fatalf("cedulaLookupValues(%q) = %v, want %v", test.input, got, test.want)
			}
		})
	}
}
