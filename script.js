const input = document.getElementById("tareaInput");
const boton = document.getElementById("agregarBtn");
const lista = document.getElementById("listaTarea");

function crearElementoTarea(tarea) {
    const elemento = document.createElement("li")
    elemento.textContent = tarea

    elemento.addEventListener("click", function () {
        elemento.classList.toggle("completada")
    })

    const botonEliminar = document.createElement("button")
    botonEliminar.classList.add("eliminar")
    botonEliminar.textContent = "X"
    botonEliminar.addEventListener("click", function (evento) {
        evento.stopPropagation()
        elemento.remove()
    })

    elemento.appendChild(botonEliminar)
    return elemento
}

function agregarTarea() {
    const tarea = input.value.trim()

    if (tarea === "") {
        return;
    }

    lista.appendChild(crearElementoTarea(tarea))
    input.value = ""
}

boton.addEventListener("click", agregarTarea)
